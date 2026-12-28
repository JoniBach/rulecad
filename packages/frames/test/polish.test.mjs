// Small things put right in frames together (issue #546): a gasket strip strained past its plastic's limit fails, as
// every other printed part does, where it only warned; a failing margin says how many times over the limit it is,
// where it said "times under" of a figure below one; a wheel plate comes back as it prints, on the bed, as every other
// printed part's solid does; and a shelf with no shelves is refused, as its message always said. A bracket join on a
// profile with no slot was already refused when this was written, and is held here beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import X1C from '@rulecad/rules/x1c.mjs';
import { check } from '@rulecad/printcheck';
import { gasketStripModel, hingeModel, wheelsModel, wheelPlate, shelf, box, load } from '../frames.mjs';
import { firstByCode } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await load();

const P = '2020-misumi-hfs5';
const margin = (m) => firstByCode(m.findings, 'fitting.margin');

test('a gasket strip strained past its limit fails and says how many times over; one within it but short of the margin asked warns', () => {
  // a 2 mm gap leaves a triangle so low that half a millimetre of squeeze strains its walls 7.6%, against PETG's 1.9%
  const low = gasketStripModel({ gap: 2, length: 100 });
  assert.equal(low.margin, 0.25);
  assert.equal(margin(low).level, 'fail');
  assert.match(margin(low).text, /a strain of 7\.6%, 4 times over PETG's 1\.9%/);
  assert.doesNotMatch(margin(low).text, /times under/);
  assert.deepEqual(margin(low).values, { strain: 0.076, limit: 0.019, margin: 0.25 });
  // within the limit, short of the 2 asked: a warning, and the right way round
  const near = gasketStripModel({ gap: 6, length: 100 });
  assert.equal(near.margin, 1.727);
  assert.equal(margin(near).level, 'warn');
  assert.match(margin(near).text, /1\.73 times under PETG's 1\.9%/);
  // at the margin asked: a pass
  const high = gasketStripModel({ gap: 8, length: 100 });
  assert.equal(margin(high).level, 'pass');
  assert.match(margin(high).text, /2\.71 times under PETG's 1\.9%/);
});

test("a printed part's failing margin says times over where its stress is past the strength, and times under where it is not", () => {
  // 10 kN across a hinge's pin: 147.23 MPa at the risers' roots against PLA's 39 MPa, 147.23 / 39 = 3.78 times over
  const broken = hingeModel(P, { sheet: 3, load: 1e4 });
  assert.equal(margin(broken).level, 'fail');
  assert.match(margin(broken).text, /147\.23 MPa, 3\.78 times over PLA's 39 MPa \(short of the 2× asked\)/);
  assert.doesNotMatch(margin(broken).text, /times under/);
  assert.equal(margin(broken).values.margin, 0.265);
  // 1500 N: under the strength, short of twice: still a fail, and still "under"
  const short = hingeModel(P, { sheet: 3, load: 1500 });
  assert.equal(margin(short).level, 'fail');
  assert.match(margin(short).text, /1\.77 times under PLA's 39 MPa \(short of the 2× asked\)/);
});

// printcheck's figures from the kit's x1c rule set (a value written as another rule's name is that rule's)
const x1c = (k) => {
  const v = X1C.rules[k]?.value;
  return typeof v === 'string' ? X1C.rules[v]?.value : v;
};
const PRINTER = Object.fromEntries(
  ['bed', 'overhang', 'layer', 'support_gap', 'bridge', 'line', 'print_gap', 'foot'].map((k) => [k, x1c(k)]),
);
const faces = (g) => jscad.geometries.geom3.toPolygons(g).map((p) => p.vertices.map((v) => [...v]));
const lowest = (g) => jscad.measurements.measureBoundingBox(g)[0][2];

test('a wheel plate comes back as it prints, on the bed, and passes printcheck as returned; fitted is asked for by name', () => {
  const m = wheelsModel('2040-openbuilds', { wheel: 'v-wheel-solid' });
  const plate = wheelPlate(m);
  assert.equal(lowest(plate), 0);
  assert.deepEqual(
    check(faces(plate), PRINTER)
      .filter((f) => f.level === 'warn' || f.level === 'fail')
      .map((f) => `${f.code}: ${f.text}`),
    [],
  );
  // the same solid as pose: 'print' gives
  assert.deepEqual(faces(wheelPlate(m, { pose: 'print' })), faces(plate));
  // fitted, it stands the wheels' gap off the face it rides over
  assert.equal(m.gap, 1.5);
  assert.equal(lowest(wheelPlate(m, { pose: 'fit' })), 1.5);
});

test('a shelf with no shelves is refused, as the message says: 1 to 20', () => {
  const size = { inside: [300, 300, 600], profile: P };
  assert.throws(
    () => shelf({ ...size, shelves: 0 }),
    (e) => e.code === 'frames.input' && e.field === 'shelves' && e.got === 0 && /1 to 20 \(got 0\)/.test(e.message),
  );
  // one, the default, and twenty are taken
  assert.equal(shelf(size).shelves, 1);
  assert.equal(shelf({ ...size, shelves: 1 }).shelves, 1);
  assert.equal(shelf({ ...size, inside: [300, 300, 1200], shelves: 20 }).shelves, 20);
  // a box has no shelves to give
  assert.throws(
    () => box({ inside: [300, 300, 300], profile: P, shelves: 0 }),
    (e) => e.code === 'frames.input',
  );
});

test('a bracket join on a profile with no slot is refused by the generator, as bracketModel refuses it', () => {
  assert.throws(
    () => box({ inside: [300, 300, 300], profile: 'tube-al-20x20x2', join: 'bracket' }),
    (e) => e.code === 'frames.fit' && /tube-al-20x20x2 has no slot in any face/.test(e.message),
  );
});
