// The motors' speed and torque held against a maker's published figures, not against the code's own formula (issue
// #379, from the November 2026 review's finding gears-motors-8: the earlier tests worked the corner speed and the DC
// line out with the same expressions as motors.mjs, so they could only agree).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motorModel, performance } from '@rulecad/motors';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

const KGCM = 0.0980665; // N m in a kg cm

test("a DC gear motor: the N20 at 6 V against Pololu's published points for its 100:1 HP motor", () => {
  // Pololu 100:1 Micro Metal Gearmotor HP 6V, https://www.pololu.com/product/1101/specs (read 2026-11-29): at its
  // most efficient it turns at 250 rpm with 0.29 kg cm on its shaft, and it gives out at most 1.3 W. Both are
  // measured points, apart from the stall and free-speed figures the motor's line is drawn between.
  const n20 = motorModel('n20');
  const at250 = performance(n20, { speed: 250 }).output.torque,
    published = 0.29 * KGCM;
  // the straight line reads a little high near free speed, where friction in the gearbox takes most: within 15%
  assert.ok(
    Math.abs(at250 - published) / published < 0.15,
    `${at250.toFixed(4)} N m at 250 rpm, Pololu ${published.toFixed(4)}`,
  );
  // the most power along the line, against the most Pololu measured
  let most = 0;
  for (let rpm = 0; rpm <= 310; rpm += 1)
    most = Math.max(most, (performance(n20, { speed: rpm }).output.torque * (rpm * 2 * Math.PI)) / 60);
  assert.ok(Math.abs(most - 1.3) / 1.3 < 0.05, `${most.toFixed(3)} W at most, Pololu 1.3 W`);
});
