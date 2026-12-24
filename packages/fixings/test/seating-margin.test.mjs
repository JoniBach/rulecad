// seating() holds the pressure under a head to fixings.load_margin, as cad's seat check does (issue #751): at or
// under half the strength of what the head sits on it passes, between half and all of it it warns, over all of it
// it fails. A strength is an estimate and a torque's clamp scatters by a quarter to a third, so a head at twice the
// pressure cad warns about used to be told "within". limit and most stay what the seat takes at full strength: the
// kit's two callers (frames' seatLimit, cad's fasten check) put the margin on them themselves, and a test across
// packages (test/seating-margin.test.mjs) holds their figures still.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seating, DEFAULTS } from '../fixings.mjs';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

const want = DEFAULTS.load_margin.value;

test('an M3 cap head on PLA at 0.45, 0.6, 0.9 and 1.1 times what its seat takes passes, warns, warns and fails', () => {
  // By hand: the M3 cap head bears on its 5.07 mm face round a 3.5 mm hole, 10.57 mm²; on PLA (35 MPa across its
  // layers) the seat takes 35 x 10.57 = 369.9 N, a tightening of 0.2 x 3 x 369.9 = 222 N·mm
  const takes = seating('M3', { material: 'pla', force: 1 }).most;
  assert.deepEqual([takes.force, takes.torque], [369.9, 222]);
  const at = (share) => seating('M3', { material: 'pla', force: share * takes.force });
  const levels = [0.45, 0.6, 0.9, 1.1].map((s) => at(s).findings[0].level);
  assert.deepEqual(levels, ['pass', 'warn', 'warn', 'fail']);
  assert.deepEqual(
    [0.45, 0.6, 0.9, 1.1].map((s) => at(s).within),
    [true, false, false, false],
    'within: at or under half the strength',
  );
  // the warning says why and names the most to tighten to, half what the seat takes, rounded down
  const warn = at(0.6).findings[0];
  assert.equal(warn.code, 'seating.pressure');
  assert.match(warn.text, /more than half of it, and a torque's clamp scatters by a quarter to a third/);
  assert.match(warn.text, /\(fixings\.load_margin\)/);
  assert.match(
    warn.text,
    /The seat takes 369\.9 N bare \(222 N·mm, 0\.222 N·m\) and 1010\.2 N on the washer \(606 N·mm, 0\.606 N·m\)/,
  );
  assert.match(warn.text, /: tighten to 110 N·mm \(0\.11 N·m\) at most, half what it takes bare/);
  // the M3 washer, 7 mm across, brings 0.6 of the bare take to 7.7 MPa, under half: it is named
  assert.match(warn.text, /the M3 washer, 7 mm across, brings it to 7\.7 MPa, under half/);
  // over all of it fails even where the washer would bring it under half: the bare head crushes the part
  const fail = at(1.1).findings[0];
  assert.match(fail.text, /too much, but the M3 washer, 7 mm across, brings it to 14\.1 MPa, under half/);
  assert.match(
    fail.text,
    /tighten to 110 N·mm \(0\.11 N·m\) at most, half what it takes bare, or spread the load wider/,
  );
  // limit and most stay what the seat takes at full strength (their callers apply the margin)
  for (const s of [0.45, 0.6, 1.1]) {
    assert.equal(at(s).limit, 35);
    assert.deepEqual(at(s).most, { force: 369.9, torque: 222, washerForce: 1010.2, washerTorque: 606 });
  }
});

test('the washer is held to the same margin: within at or under half the strength, and its warning names it', () => {
  // 500 N·mm on an M3 (833.3 N): 78.9 MPa bare, over PLA's 35; 28.9 MPa on the washer, within 35 but over half of it
  const r = seating('M3', { material: 'pla', torque: 500 });
  assert.equal(r.washer.pressure, 28.9);
  assert.equal(r.washer.within, false, '28.9 MPa is over half of 35');
  assert.equal(r.findings[0].level, 'fail');
  assert.match(r.findings[0].text, /the M3 washer, 7 mm across, only brings it to 28\.9 MPa, more than half of it/);
  // 250 N·mm (416.7 N): 39.4 MPa bare, over 35; 14.4 MPa on the washer, under half
  const w = seating('M3', { material: 'pla', torque: 250 });
  assert.equal(w.washer.within, true);
  assert.equal(w.findings[0].level, 'fail', 'the bare head is over its strength');
  // every level follows the bare pressure against the margin, as cad's seat check does
  for (const force of [50, 150, 180, 190, 250, 360, 380, 600, 1200]) {
    const s = seating('M3', { material: 'pla', force }),
      p = force / s.area,
      level = p * want <= s.limit + 1e-6 ? 'pass' : p <= s.limit + 1e-6 ? 'warn' : 'fail';
    assert.equal(s.findings[0].level, level, `${force} N, ${s.pressure} MPa on ${s.limit}`);
  }
});

test('a fully tightened M3 on aluminium, 207.1 MPa against 276, warns: within its strength, but not twice over', () => {
  const r = seating('M3', { material: 'al6061' });
  assert.equal(r.pressure, 207.1);
  assert.equal(r.findings[0].level, 'warn');
  assert.equal(r.within, false);
  // where the most to tighten to is more than a screw tightened fully, the warning still names it
  assert.match(r.findings[0].text, /tighten to [\d.]+ N·mm \([\d.]+ N·m\) at most, half what it takes bare/);
});
