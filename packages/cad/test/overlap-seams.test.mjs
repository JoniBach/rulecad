// The overlap check on meshes with seams. A JSCAD union can leave a film across a bore where two of its solids meet
// (here a gear's top face and the drum unioned onto it): a face of no thickness, its edges open. JSCAD's intersection of
// that wheel with the shaft in its bore is then the film clipped to the shaft, a flat disc, and JSCAD measures a flat
// disc's "volume" to the world's origin: 19.51 mm² × 6 mm / 3 = 39.018 mm³ at the gear's top, more the higher it sits.
// The check reported that as an overlap, though no material is in the bore. A real overlap still fails, with Manifold
// and without it; a small one measured only by JSCAD, or one through an open seam, is a warning that names Manifold.
// The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, object, write as put } from './helpers.mjs';

// The wheel: a 36-tooth spur gear with a 5.5 mm bore, a drum and a flared flange unioned on, the bore cut through,
// all in JSCAD; then what the union left at the seam: a film across the bore (a flat 32-sided face at the gear's top),
// or a tent (two faces meeting at a ridge, which enclose nothing either)
const WHEEL = (seam) => `import jscad from '@jscad/modeling'
const { cylinder, cylinderElliptic } = jscad.primitives
const { geom3, poly3 } = jscad.geometries
export function main (v) {
  const g = v.gears.spur({ module: v.module, teeth: v.teeth, width: v.width, bore: v.bore })
  const drum = cylinder({ radius: 9, height: 12, center: [0, 0, v.width + 6] })
  const flange = cylinderElliptic({ startRadius: [9, 9], endRadius: [13, 13], height: 4, center: [0, 0, v.width + 14] })
  const wheel = v.ops.subtract(v.ops.union(g, drum, flange), cylinder({ radius: v.bore / 2, height: 80, center: [0, 0, 10] }))
  const r = v.bore / 2, z = v.width
  const seam = ${
    seam === 'film'
      ? '[Array.from({ length: 32 }, (_, i) => [r * Math.cos((i * Math.PI) / 16), r * Math.sin((i * Math.PI) / 16), z])]'
      : '[[[-r, -1, z], [r, -1, z], [0, 0, z + 1]], [[r, 1, z], [-r, 1, z], [0, 0, z + 1]]]'
  }
  return geom3.create([...geom3.toPolygons(wheel), ...seam.map((p) => poly3.create(p))])
}
`;

test("a JSCAD wheel's seam film across its bore is no overlap with its shaft; a real 1 mm³ overlap fails with Manifold and without; a small or open one without Manifold warns", () => {
  const { ws, cad, done } = workspace(),
    write = (f, x) => put(ws, f, x);
  try {
    // manifold-3d is installed in this repository, so it is hidden from one run of the check: importing it fails, as
    // it does where it was never installed (as test/flush-overlap.test.mjs does)
    write(
      'hooks.mjs',
      "export async function resolve(s, c, next) { if (s === 'manifold-3d' || s.startsWith('manifold-3d/')) throw Object.assign(new Error(`Cannot find package '${s}'`), { code: 'ERR_MODULE_NOT_FOUND' }); return next(s, c); }\n",
    );
    write(
      'hide-manifold.mjs',
      `import { register } from 'node:module';\nregister(${JSON.stringify(pathToFileURL(path.join(ws, 'hooks.mjs')).href)});\n`,
    );
    const gear = {
      variables: {
        module: { value: 1.5, unit: 'mm', rule: 'Tooth size' },
        teeth: { value: 36, rule: 'Teeth' },
        width: { value: 6, unit: 'mm', rule: 'Face width' },
        bore: { value: 5.5, unit: 'mm', rule: 'Shaft bore' },
      },
    };
    object(ws, 'winder/wheel', gear, WHEEL('film'));
    object(ws, 'winder/tented', gear, WHEEL('tent'));
    object(
      ws,
      'winder/shaft',
      { variables: { d: { value: 5, unit: 'mm', rule: 'Shaft' } } },
      "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.primitives.cylinder({ radius: v.d / 2, height: 40, center: [0, 0, 20] }) }\n",
    );
    object(
      ws,
      'winder/block',
      { variables: { side: { value: 10, unit: 'mm', rule: 'A side' } } },
      "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.primitives.cuboid({ size: [v.side, v.side, v.side], center: [v.side / 2, v.side / 2, v.side / 2] }) }\n",
    );
    // Each pair well apart from the others: the wheel on its shaft at the origin, and again higher up (where the film's
    // misread grew, to 92.3 mm³ in the reviewer's assembly); the tented wheel on its shaft; two blocks into each other
    // by 1 × 1 × 1 mm at a corner, and two by 0.5 × 0.5 × 1 mm
    write('projects/winder/assemblies/drive.json', {
      title: 'Drive',
      items: [
        { id: 'wheel', object: 'wheel', at: [0, 0, 0] },
        { id: 's', object: 'shaft', at: [0, 0, -5] },
        { id: 'high', object: 'wheel', at: [0, 100, 8.2] },
        { id: 'hs', object: 'shaft', at: [0, 100, 3.2] },
        { id: 'tented', object: 'tented', at: [100, 0, 0] },
        { id: 'ts', object: 'shaft', at: [100, 0, -5] },
        { id: 'a', object: 'block', at: [200, 0, 0] },
        { id: 'b', object: 'block', at: [209, 9, 9] },
        { id: 'c', object: 'block', at: [300, 0, 0] },
        { id: 'd', object: 'block', at: [309.5, 9.5, 9] },
      ],
    });
    const overlaps = (c) => {
      const r = c.run('check', 'winder/drive', '--json');
      assert.ok(r.json, r.out);
      return r.json.findings.filter((x) => x.code === 'overlap');
    };
    const pairs = (f) => (f?.refs?.overlaps ?? []).map((x) => `${x.a}/${x.b}`).sort();

    // Without Manifold (JSCAD measures every pair)
    const jscad = overlaps(cad.with({ node: ['--import', pathToFileURL(path.join(ws, 'hide-manifold.mjs')).href] }));
    const fail = jscad.find((x) => x.level === 'fail'),
      warn = jscad.find((x) => x.level === 'warn');
    assert.deepEqual(pairs(fail), ['a.body/b.body'], JSON.stringify(jscad));
    assert.match(fail.text, /a\.body and b\.body overlap by 1 mm³/);
    assert.deepEqual(pairs(warn), ['c.body/d.body', 'tented.body/ts.body'], JSON.stringify(jscad));
    assert.match(warn.text, /manifold-3d/);
    assert.match(warn.text, /"engine": "manifold"/);
    assert.doesNotMatch(JSON.stringify(jscad), /wheel\.body|high\.body/, 'the film is no overlap');

    // With Manifold: the blocks are measured exactly, and both fail; the wheels, which Manifold can't read as closed
    // solids (their seams are open), fall back to JSCAD's measure, as above
    const manifold = overlaps(cad);
    const mfail = manifold.find((x) => x.level === 'fail'),
      mwarn = manifold.find((x) => x.level === 'warn');
    assert.deepEqual(pairs(mfail), ['a.body/b.body', 'c.body/d.body'], JSON.stringify(manifold));
    assert.deepEqual(pairs(mwarn), ['tented.body/ts.body'], JSON.stringify(manifold));
    assert.doesNotMatch(JSON.stringify(manifold), /wheel\.body|high\.body/, 'the film is no overlap');
  } finally {
    done();
  }
});
