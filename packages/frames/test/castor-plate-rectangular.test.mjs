// A castor plate bends at the beam's edge both ways, each pair of bolts on its own lever over its own section (#377).
// Half the load goes up each pair: across x the pair at ±hx bends the plate on a lever of hx less the beam's half
// width, over the plate's whole depth (2Y); across y the same with hy over its width (2X). The check once took the
// short lever over the wide section, so a rectangular castor's plate read up to 8.5 times stronger than it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { castorPlateModel, footModel, levellingFootModel, stackingFootModel, END_DEFAULTS } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const S = 39; // PLA's strength, MPa (pla.strength)
// the closed form: a plate t thick and w wide, bent by M at its root, is stressed 6 M / (w t²)
const closed = (m, F = END_DEFAULTS.load.value) => {
  const [hx, hy] = m.holes.map((x) => x / 2),
    half = 10, // (2020: 20 mm square)
    t = m.thickness;
  const x = (6 * (F / 2) * (hx - half)) / (m.size.y * t * t),
    y = (6 * (F / 2) * (hy - half)) / (m.size.x * t * t);
  return { x, y, worst: Math.max(x, y) };
};
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${what}: ${a} against ${b}`);

test('a rectangular castor plate is checked on its long lever over its own section, and sized from it', () => {
  // the review's case: [100, 40], M6. Across x the lever is 50 - 10 = 40 mm over the plate's 54 mm depth; across y,
  // 20 - 10 = 10 mm over its 114 mm width. The long lever governs: 6 x 125 x 40 / (54 x 11²) = 4.59 MPa, where the
  // short lever over the wide section gave 0.59 MPa and a margin of 66
  const m = castorPlateModel('2020-misumi-hfs5', { holes: [100, 40], thread: 'M6' }),
    c = closed(m);
  assert.ok(c.x > 4 * c.y, 'the long lever is the worse way');
  near(m.stress, c.worst, 0.05, 'stress against the long-lever closed form');
  near(m.margin, S / c.worst, 0.05, 'margin against the long-lever closed form');
  assert.ok(m.margin >= 2, `sized to the 2× asked (${m.margin})`);
  assert.ok(m.margin < 20, `no longer read many times stronger than it is (${m.margin})`);
  assert.equal(m.load.what, "250 N up the castor, half on each pair of its bolts, 40 mm past the beam's edge");
  // the same castor turned a quarter: its long lever is across y now, and its figures the same
  const turned = castorPlateModel('2020-misumi-hfs5', { holes: [40, 100], thread: 'M6' });
  assert.deepEqual([turned.thickness, turned.stress, turned.margin], [m.thickness, m.stress, m.margin]);
  near(turned.stress, closed(turned).worst, 0.05, 'turned');
  // a square castor bends alike both ways, as before
  const sq = castorPlateModel('2020-misumi-hfs5', { holes: [60, 60], thread: 'M6' }),
    cs = closed(sq);
  near(cs.x, cs.y, 1e-9, 'square: both ways alike');
  near(sq.stress, cs.worst, 0.05, 'square');
  // at a heavier load the plate grows thicker to keep the margin
  const heavy = castorPlateModel('2020-misumi-hfs5', { holes: [100, 40], thread: 'M6', load: 1250 });
  assert.ok(heavy.thickness > m.thickness, `${heavy.thickness} over ${m.thickness} mm`);
  near(heavy.stress, closed(heavy, 1250).worst, 0.05, 'heavy');
  assert.ok(heavy.margin >= 2, `heavy margin ${heavy.margin}`);
});

test("a castor plate's four bolts are its hardware, with their nuts and washers, a seat finding and a torque", () => {
  const m = castorPlateModel('2020-misumi-hfs5', { holes: [100, 40], thread: 'M6' });
  // M6 caps on PLA (35 MPa under a head, pla.strength_z): the bare head's seat (its 9.38 mm bearing face, m6.head_face)
  // takes 1184.6 N, short of a full tightening (8754 N), so a 12 mm washer goes
  // under each; through 11 mm of plate, 1.6 mm of washer and a 3 mm top plate into a nut, M6x25 is the shortest sold
  assert.deepEqual(
    m.hardware.map((h) => [h.kind, h.name, h.count]),
    [
      ['screw', 'M6x25 cap', 4],
      ['washer', 'M6 washer', 4],
      ['nut', 'M6 hex nut', 4],
    ],
  );
  const bolts = m.screws.filter((x) => x.into === 'castor');
  assert.equal(bolts.length, 4);
  for (const b of bolts) assert.deepEqual([b.thread, b.length, b.washer], ['M6', 25, true]);
  const [seat] = m.findings.filter((x) => x.code === 'fitting.seat');
  assert.equal(seat.level, 'pass', seat.text);
  // half what the washer's seat takes (2724.4 N, 3.27 N·m), as a torque's clamp scatters: 1.63 N·m
  assert.equal(seat.values.torque, 1.63);
  assert.equal(m.torque, 1.63);
  assert.equal(seat.values.washer, true);
  assert.match(seat.text, /four M6x25 cap bolts hold the castor/);
  assert.match(seat.text, /tighten each to 1\.63 N·m at most/);
  assert.match(seat.text, /END_DEFAULTS\.top, an estimate/);
  // a thicker top plate, given, makes the bolts longer and drops the estimate
  const thick = castorPlateModel('2020-misumi-hfs5', { holes: [100, 40], thread: 'M6', top: 8 });
  assert.equal(thick.hardware[0].name, 'M6x30 cap');
  assert.doesNotMatch(thick.findings.find((x) => x.code === 'fitting.seat').text, /END_DEFAULTS\.top/);
  assert.throws(
    () => castorPlateModel('2020-misumi-hfs5', { holes: [100, 40], thread: 'M6', top: 0 }),
    /top is the castor's top plate's thickness/,
  );
  // a washer under each head needs room beside the beam: holes that leave a head room, and not its washer, keep the
  // bare head, tightened to what its own seat takes (half of 1184.6 N, on its 9.38 mm bearing face: 0.71 N·m), and no
  // washer is listed
  const cramped = castorPlateModel('2020-misumi-hfs5', { holes: [32, 32], thread: 'M6' }),
    cs = cramped.findings.find((x) => x.code === 'fitting.seat');
  assert.deepEqual(
    cramped.hardware.map((h) => h.kind),
    ['screw', 'nut'],
  );
  assert.deepEqual([cs.level, cs.values.washer, cs.values.torque, cramped.torque], ['pass', false, 0.71, 0.71]);
  assert.match(
    cs.text,
    /an M6 washer, 12 mm across, has no room beside the beam .* so each head bears on the plate bare/,
  );
  assert.ok(cramped.screws.filter((x) => x.into === 'castor').every((x) => !x.washer));
  // holes under the head itself are refused
  assert.throws(
    () => castorPlateModel('2020-misumi-hfs5', { holes: [30, 30], thread: 'M6' }),
    /under the beam's outline and an M6 head \(16 mm\)/,
  );
});

test("each end part's screw into the end has a torque line from the plastic under its head", () => {
  for (const m of [
    footModel('2020-misumi-hfs5'),
    levellingFootModel('2020-misumi-hfs5'),
    stackingFootModel('2020-misumi-hfs5'),
    castorPlateModel('2020-misumi-hfs5', { holes: [60, 60], thread: 'M6' }),
  ]) {
    const [t] = m.findings.filter((x) => x.code === 'fitting.torque');
    assert.ok(t, `${m.fitting} has a torque line`);
    // an M5 cap on PLA: its seat, out to its 8.03 mm bearing face (m5.head_face), takes about 910 N at 35 MPa, a
    // tightening of 0.91 N·m; half that, as cad's fasten.seat says
    assert.equal(t.values.torque, 0.45, m.fitting);
    assert.match(t.text, /^tighten the M5 cap into the end to 0\.45 N·m at most/, m.fitting);
  }
});
