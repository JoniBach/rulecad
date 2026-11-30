// A flat part's analysis in cad check reads a problem's supports and loads as cad optimise does: a box or a polygon
// is the whole region (grown by three quarters of a cell, as topopt's discretise grows it), a point is a point and a
// radius. Until #360 the analysis read every region as a point and a radius, so a box clamped along an edge became one
// point (the plate about nine times too soft) and a polygon crashed the check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object } from './helpers.mjs';

// A PLA plate 60 × 10 × 4 mm lying on the bed, clamped along its left end, pushed 10 N in its own plane at its tip
// (along -y, across its 10 mm). Beam theory (Euler-Bernoulli): F L³ / (3 E I) = 10 × 60³ / (3 × 2680 × 4 × 10³ / 12)
// = 0.806 mm, E being PLA's modulus along the layers (packages/rules/pla.json).
const BEAM = (10 * 60 ** 3) / (3 * 2680 * ((4 * 10 ** 3) / 12));
const tip = [{ at: [60, 0], r: 1, force: [0, -10], case: 'down' }];
const box = [{ at: [0.5, 0], size: [1, 10] }];

function plate() {
  const w = workspace();
  object(
    w.ws,
    'opt/bar',
    { variables: {}, analysis: [{ problem: 'beam' }] },
    "import jscad from '@jscad/modeling'\nexport function main () { return jscad.primitives.cuboid({ size: [60, 10, 4], center: [30, 0, 2] }) }\n",
  );
  const problem = (supports, loads = tip, extra = {}) =>
    fs.writeFileSync(
      path.join(w.ws, 'projects', 'opt', 'problems', 'beam.json'),
      JSON.stringify({
        title: 'Cantilever',
        material: 'pla',
        thickness: 4,
        cell: 1,
        volume: 0.9,
        space: { at: [30, 0], size: [60, 10] },
        supports,
        loads,
        ...extra,
      }),
    );
  fs.mkdirSync(path.join(w.ws, 'projects', 'opt', 'problems'), { recursive: true });
  // the deflection cad check reports for the plate, or the run's output when it reports none
  const deflection = () => {
    const r = w.cad.run('check', 'opt/bar', '--json'),
      f = r.json?.findings?.find((x) => x.code === 'fea.deflection');
    assert.ok(f, r.out.slice(-800));
    return f.values.deflection;
  };
  return { ...w, problem, deflection };
}

const near = (got, want, what) =>
  assert.ok(Math.abs(got / want - 1) <= 0.1, `${what}: ${got.toFixed(3)} mm, not within 10% of ${want.toFixed(3)} mm`);

test('a plate clamped along its end by a box support bends as beam theory says, and as cad optimise reads the same problem at volume 1', () => {
  const { cad, problem, deflection, done } = plate();
  try {
    problem(box);
    const analysed = deflection();
    near(analysed, BEAM, 'the analysis of the box-clamped plate');
    // cad optimise at volume 1 fills the whole space, so it is the same plate on the same problem: its compliance over
    // the force (how far the load moves along itself) is the analysis's deflection
    problem(box, tip, { volume: 1 });
    const o = cad.run('optimise', 'opt/beam');
    assert.equal(o.status, 0, o.out);
    const moves = /down: moves ([\d.]+) mm along its load/.exec(o.out);
    assert.ok(moves, o.out);
    near(analysed, Number(moves[1]), 'the analysis against cad optimise at volume 1');
  } finally {
    done();
  }
});

test('a polygon support, a polygon load and a part support are analysed as the regions they are, and a region off the part is refused by name', () => {
  const { ws, cad, problem, deflection, done } = plate();
  try {
    problem([
      {
        points: [
          [-0.5, -5.5],
          [1.4, -5.5],
          [1.4, 5.5],
          [-0.5, 5.5],
        ],
      },
    ]);
    near(deflection(), BEAM, 'the plate clamped by a polygon');
    problem(box, [
      {
        points: [
          [59.4, -5.5],
          [60.5, -5.5],
          [60.5, 5.5],
          [59.4, 5.5],
        ],
        force: [0, -10],
        case: 'down',
      },
    ]);
    near(deflection(), BEAM, 'the plate pushed by a polygon at its tip');
    // a support that is another design's part (its section halfway up): a clamp over the plate's end
    object(
      ws,
      'opt/clamp',
      { variables: {} },
      "import jscad from '@jscad/modeling'\nexport function main () { return jscad.primitives.cuboid({ size: [2, 11, 4], center: [0.4, 0, 2] }) }\n",
    );
    problem([{ part: 'clamp' }]);
    near(deflection(), BEAM, 'the plate clamped by a part');
    // a box that catches no node of the part is still refused with the words it always had
    problem([{ at: [100, 0], size: [1, 10] }]);
    assert.match(cad.run('check', 'opt/bar', '--json').out, /a support at 100, 0 isn't on the part/);
    // and so is a polygon, which has no single place to name
    problem([
      {
        points: [
          [100, 0],
          [101, 0],
          [101, 1],
        ],
      },
    ]);
    assert.match(cad.run('check', 'opt/bar', '--json').out, /a support isn't on the part/);
  } finally {
    done();
  }
});
