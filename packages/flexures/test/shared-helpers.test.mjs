// The catalogue's helpers written once (issue #468; the review's finding flexures-catalogue-5). A size was checked by
// five copies of one rule, each refusing with a code of its own (cell.size, developable.size, kirigami.size,
// lattice.size, and none at all), so a design could not tell a size refused by one model from another's without
// knowing which module it came from. beamOutline was exported from bistables.mjs and copied word for word into
// stages.mjs; pad, rect and the outline turned anticlockwise were copied between files. Now one size check (code
// flexure.size) and one module of outlines (outline.mjs), and the geometry from @rulecad/fea/geom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as f from '@rulecad/flexures';
import { beamOutline as fromBistables } from '../bistables.mjs';
import { beamOutline, rect, pad, outlineOf } from '../outline.mjs';
import jscad from '@jscad/modeling';

const petg = f.flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 });
const refusedFor = (fn) => {
  try {
    fn();
  } catch (e) {
    return { code: e.code, message: e.message };
  }
  return null;
};

test('a size of 0 is refused alike by every model that checks one: code flexure.size, the model and the size named', () => {
  const tube = { radius: 20, wall: 2.5, height: 20, joints: [210, 150, 30, -30], hinge: { flex: 8, thickness: 0.84 } };
  const cases = [
    ['curvedCellModel', () => f.curvedCellModel({ length: 60, rise: 3, thickness: 0, width: 6 }, petg), 'thickness'],
    ['tubeFourBarModel', () => f.tubeFourBarModel({ ...tube, wall: 0 }, petg), 'wall'],
    ['neckHingeModel', () => f.neckHingeModel({ neck: 0, radius: 1, depth: 2 }, petg), 'neck'],
    ['latticeCell', () => f.latticeCell({ slant: 0, upright: 6, angle: 30, thickness: 0.84, depth: 6 }, petg), 'slant'],
    [
      'gripperJawsModel',
      () =>
        f.gripperJawsModel(
          {
            width: 0,
            leaf: { length: 39, thickness: 0.84, apart: 14, fillet: 0 },
            bar: { inner: 14, width: 5 },
            horn: { reach: 18, open: 65 },
            jaws: { from: 20, to: 30, gap: 1 },
          },
          petg,
        ),
      'width',
    ],
  ];
  for (const [name, fn, key] of cases) {
    const r = refusedFor(fn);
    assert.ok(r, `${name} refuses a ${key} of 0`);
    assert.equal(r.code, 'flexure.size', `${name}: ${r.message}`);
    assert.match(r.message, new RegExp(`${name}.*: ${key} is .*a size above 0 \\(got 0\\)`), name);
  }
});

test('one beam outline, one rectangle, one pad: bistables.mjs exports the one outline.mjs draws, and no module copies them', () => {
  assert.equal(fromBistables, beamOutline);
  assert.equal(f.beamOutline, undefined, "it stays out of the package's own exports, as before");
  const half = () => 0.5,
    g = beamOutline([0, 0], [10, 0], half, 10, 1, 2);
  const pts = jscad.geometries.geom2.toPoints(g),
    xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [-2, 12, -0.5, 0.5]);
  assert.equal(jscad.measurements.measureArea(rect(1, 4, -1, 1)), 6);
  const p = pad([0, 0], [1, 0], 2, 3);
  assert.ok(Math.abs(jscad.measurements.measureArea(p) - 6) < 1e-9);
  // an outline given clockwise is drawn anticlockwise, as JSCAD's run
  const cw = [
      [0, 0],
      [0, 2],
      [3, 2],
      [3, 0],
    ],
    o = outlineOf(cw);
  assert.ok(jscad.measurements.measureArea(o) > 0);
  // no module of the catalogue defines its own again
  const dir = new URL('../', import.meta.url),
    copies = [];
  for (const file of fs
    .readdirSync(dir)
    .filter((x) => x.endsWith('.mjs') && !['outline.mjs', 'test.mjs'].includes(x))) {
    const text = fs.readFileSync(new URL(file, dir), 'utf8');
    for (const name of ['beamOutline', 'pad', 'rect', 'ccw', 'segDist'])
      if (new RegExp(`^(?:export )?(?:const|function) ${name}\\b`, 'm').test(text)) copies.push(`${file} ${name}`);
    if (/^(?:const|function) size\b/m.test(text)) copies.push(`${file} size`);
    if (/\b\w+\[1\] > \w+ !== \w+\[1\] > \w+|\by\w? > y !== \w+ > y\b/.test(text))
      copies.push(`${file} point in polygon`);
    // a loop's area summed by hand to turn it anticlockwise (geom's signedArea and anticlockwise do it)
    if (/\w+\[0\] \* \w+\[1\] - \w+\[0\] \* \w+\[1\]/.test(text)) copies.push(`${file} signed area`);
  }
  assert.deepEqual(copies, []);
});
