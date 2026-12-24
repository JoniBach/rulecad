// fittingFE's peak, read on a printed fitting as it is sized (#369). Read at every cube's corners, its peak sat where
// the cubes step inward, over a bracket's round or at the root of its tongue: a reading that grows as the cubes
// shrink, so a bracket's size jumped with them. A PETG bracket of MISUMI's 2020 read 9.9 MPa at 5.8 mm thick and 16.8
// at 6 mm (its cubes 1.93 then 2 mm), was sized 6 mm, and then no sold M4 screw fitted both its slot nuts. And a
// fitting thickened so a sold screw fits was not solved again at its new thickness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bracketModel, plateModel } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const coded = (m, code) => m.findings.filter((f) => f.code === code);

test("a PETG bracket from MISUMI's 2020 to the kit's printable 2020, on M4 drop-in nuts at 100 N, keeps twice its margin and takes a sold screw into both slot nuts", () => {
  const m = bracketModel('2020-misumi-hfs5', {
    other: '2020-printed',
    nut: 'drop-in',
    material: 'petg',
    face: 'back',
    otherFace: 'top',
  });
  // (M4x10 into MISUMI's nut and M4x12 into the printable slot's, seated lower on its sloped lips, both fit only
  // from 4.45 to 5.6 mm of fitting)
  assert.ok(m.thickness <= 5.6, `${m.thickness} mm`);
  const screw = coded(m, 'fitting.screw')[0],
    margin = coded(m, 'fitting.margin')[0];
  assert.equal(screw.level, 'pass', screw.text);
  assert.match(screw.text, /^M4x10 cap and M4x12 cap: /);
  assert.equal(margin.level, 'pass', margin.text);
  assert.ok(m.margin >= 2, `margin ${m.margin}`);
});

test("a bracket's thickness goes up with its load, never down, and each keeps twice its margin", () => {
  let last = 0;
  for (const load of [80, 90, 100, 110, 120]) {
    const m = bracketModel('2020-misumi-hfs5', { nut: 'drop-in', material: 'petg', thread: 'M4', load });
    assert.ok(m.thickness >= last - 1e-9, `${load} N: ${m.thickness} mm, after ${last} mm`);
    assert.ok(m.margin >= 2, `${load} N: margin ${m.margin}`);
    last = m.thickness;
  }
});

test("a gusset thickened so a sold screw fits is solved again there, and keeps twice its margin: OpenBeam's 1515 L gusset in PLA", () => {
  const m = plateModel('profile-1515-openbeam', { shape: 'L', material: 'pla' });
  const margin = coded(m, 'fitting.margin')[0];
  assert.equal(margin.level, 'pass', margin.text);
  assert.ok(m.margin >= 2, `margin ${m.margin} at ${m.thickness} mm`);
  assert.equal(coded(m, 'fitting.screw')[0].level, 'pass');
});
