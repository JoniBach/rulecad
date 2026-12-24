// A foot bears on the area that really bears (#378): the beam's end meets the pad over the beam's own section, which
// is smaller than the pad, so a plain foot and a stacking foot take the load over the smaller of the two. A bought
// stud's levelling foot carries its load from the stud's nut into the body over the nut's hex seat, less the stud's
// hole. footAt judges a part as drawn at another load (the frame's reaction at that foot), its sizes unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixingModel, nutModel } from '@rulecad/fixings';
import {
  footModel,
  stackingFootModel,
  levellingFootModel,
  castorPlateModel,
  footAt,
  section,
  profileModel,
} from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await Promise.all([loadFrames(), loadFixings()]);

const SECTION_2020 = 182.49; // mm², the 2020's drawn section (cad's beam.mass line)
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${what}: ${a} against ${b}`);

test("a 2020 foot bears on the beam's section, not its wider pad: 250 / 182.49 MPa", () => {
  const sec = section(profileModel('2020-misumi-hfs5'), { torsion: false }).area;
  near(sec, SECTION_2020, 0.001, "the 2020's section");
  const m = footModel('2020-misumi-hfs5');
  near(m.stress, 250 / SECTION_2020, 0.002, 'stress');
  assert.equal(m.bearing.on, 'section');
  near(m.bearing.area, SECTION_2020, 0.001, 'bearing area');
  const said = m.findings.find((x) => x.code === 'fitting.margin');
  assert.match(said.text, /182\.49 mm² of the beam's section/);
});

test("a stacking foot bears on the beam's section too", () => {
  const m = stackingFootModel('2020-misumi-hfs5');
  near(m.stress, 250 / SECTION_2020, 0.002, 'stress');
  assert.equal(m.bearing.on, 'section');
});

test("a bought stud's levelling foot bears on its nut's hex seat less the stud's hole", () => {
  const m = levellingFootModel('2020-misumi-hfs5', { stud: 'M8' }),
    n = nutModel('M8'),
    seat = (Math.sqrt(3) / 2) * n.flats ** 2 - (Math.PI / 4) * (fixingModel('M8').major + 0.6) ** 2;
  near(m.bearing.area, seat, 0.002, 'the nut seat');
  assert.equal(m.bearing.on, 'nut');
  near(m.stress, 250 / seat, 0.002, 'stress');
});

test('footAt judges a part as drawn at another load: its stress scales, its sizes stay', () => {
  for (const m of [
    footModel('2020-misumi-hfs5'),
    levellingFootModel('2020-misumi-hfs5'),
    stackingFootModel('2020-misumi-hfs5'),
    castorPlateModel('2020-misumi-hfs5', { holes: [60, 60], thread: 'M6' }),
  ]) {
    const at = footAt(m, 987, { from: "the frame's reaction at z1.a" });
    near(at.stress, (m.stress * 987) / 250, 0.01, `${m.fitting} stress`);
    near(at.margin, (m.margin * 250) / 987, 0.01, `${m.fitting} margin`);
    assert.equal(at.load.force, 987);
    assert.equal(at.drawnFor, 250);
    assert.deepEqual(at.size, m.size, `${m.fitting}: the part as drawn`);
    const said = at.findings.find((x) => x.code === 'fitting.margin');
    assert.equal(said.values.load, 987);
    assert.match(said.text, /987 N/);
    assert.match(said.text, /the frame's reaction at z1\.a/);
    assert.equal(at.findings.length, m.findings.length, `${m.fitting}: the same findings`);
  }
  // the review's case: a printed M12 levelling foot on 2020 at 987 N is short of the 2x asked
  const lv = footAt(levellingFootModel('2020-misumi-hfs5'), 987);
  near(lv.margin, 1.56, 0.02, 'levelling foot margin at 987 N');
  assert.equal(lv.findings.find((x) => x.code === 'fitting.margin').level, 'fail');
  // a castor plate's bolts: each clamps it with twice its share of the load, or the seat warns
  const cp = castorPlateModel('2020-misumi-hfs5', { holes: [60, 60], thread: 'M6' }),
    clamp = cp.findings.find((x) => x.code === 'fitting.seat').values.clamp,
    heavy = footAt(cp, clamp * 2 + 100).findings.find((x) => x.code === 'fitting.seat');
  assert.equal(heavy.level, 'warn');
  assert.equal(heavy.values.share, +((clamp * 2 + 100) / 4).toFixed(3));
  assert.throws(() => footAt(cp, -1), /load/);
});
