// A ledge half a millimetre wide is reported however the surface under it is cut into triangles (#856). check()
// leaves out an underside no wider than a print line anywhere (a step of a slope cut in layers), and the width it
// went by was the best of a few points spread over each triangle: a lower bound, short by up to a sixth of a
// triangle's side. On the lighter gear meshes of #827 the stepped planets' 0.5 mm ledge read 0.417 mm, under a line,
// and went unreported. The ledge here is that one in miniature: a low triangle 10 mm long reaching 0.5 mm out past
// the wall under it (test/defects/printcheck/_ledge.mjs), the widest circle in it 0.4987 mm across.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, widest } from '@rulecad/printcheck';
import { ledgeBlock, ledgeCut, circleIn, LEDGE } from '../../../test/defects/printcheck/_ledge.mjs';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const CUTS = ['whole', 'quarters', 'fan', 'strip', 'skewed'];

test('the widest circle in a thin ledge reads within 0.01 mm of its true width, however the ledge is cut', () => {
  for (const apex of [LEDGE.C, [4.3, 0.3], [7.9, 0.62]]) {
    const truth = circleIn([LEDGE.A, LEDGE.B, apex]);
    for (const how of CUTS) {
      const read = widest(ledgeCut(how, { apex }));
      assert.ok(
        Math.abs(read - truth) <= 0.01,
        `apex ${apex}, cut ${how}: read ${read.toFixed(4)} mm, truly ${truth.toFixed(4)} mm`,
      );
    }
  }
});

test('the 0.5 mm ledge warns both as one big triangle and cut fine', () => {
  for (const fine of [false, true]) {
    const found = check(ledgeBlock({ fine }), printer, { slice: false });
    assert.equal(found.find((x) => x.code === 'print.closed')?.level, 'pass', said(found));
    const ledge = found.filter((x) => x.code === 'print.ledge');
    assert.ok(ledge.length === 1 && ledge[0].level === 'warn', `fine ${fine}:\n${said(found)}`);
    assert.match(ledge[0].text, /0\.5 mm/, `fine ${fine}:\n${said(found)}`);
  }
});

test('a ledge narrower than a print line is still left to the perimeter, however it is cut', () => {
  for (const fine of [false, true]) {
    const found = check(ledgeBlock({ apex: [4.3, 0.3], fine }), printer, { slice: false });
    assert.equal(found.filter((x) => x.code === 'print.ledge').length, 0, `fine ${fine}:\n${said(found)}`);
  }
});

test('an underside wholly over a support top reads at once, however many sides the top has', () => {
  // (the finer reading halves a piece while a wider circle could hide in it; a piece wholly over a top holds none, so
  // it is not halved: halved, it went on to the reading's whole budget, seconds against a top of 256 sides)
  const ring = Array.from({ length: 256 }, (_, i) => [
    10 + 15 * Math.cos((2 * Math.PI * i) / 256),
    10 + 15 * Math.sin((2 * Math.PI * i) / 256),
  ]);
  const face = [
    [0, 0],
    [20, 0],
    [20, 20],
    [0, 20],
  ];
  const started = performance.now();
  assert.equal(
    widest([face], () => false, [ring]),
    0,
  );
  const took = performance.now() - started;
  assert.ok(took < 1500, `took ${Math.round(took)} ms`);
  // (a top under part of it: the widest circle is in the corners left uncovered, reaching to the top's corner)
  const top = [
    [5, 5],
    [15, 5],
    [15, 15],
    [5, 15],
  ];
  assert.ok(Math.abs(widest([face], () => false, [top]) - 2 * Math.hypot(5, 5)) <= 0.01);
});
