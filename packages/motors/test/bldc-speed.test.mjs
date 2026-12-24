// A brushless motor's torque falls with speed (issue #406, from the November 2026 review's finding gears-motors-5:
// performance() held a gimbal motor's torque flat right up to its no-load speed, so a load check at speed passed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motorModel, performance } from '@rulecad/motors';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

const bldc = motorModel('bldc2204'),
  at = (m, speed) => performance(m, { speed }).motor.torque,
  kt = 60 / (2 * Math.PI * 260);

test('a brushless motor near its no-load speed is credited with little torque', () => {
  const stall = at(bldc, 0);
  assert.ok(Math.abs(stall - kt * 0.6) < 1e-9, 'standing, Kt times its rated current');
  assert.ok(at(bldc, 3000) < stall / 5, `${at(bldc, 3000)} N m at 3000 rpm, ${stall} stalled`);
  assert.ok(at(bldc, 3100) < at(bldc, 3000));
  assert.equal(at(bldc, 3120), 0, 'nothing at its no-load speed, Kv times V');
  // the straight line through the winding: T = Kt (V - n / Kv) / R
  const R = bldc.figures.resistance.value;
  assert.ok(Math.abs(at(bldc, 2600) - (kt * (12 - 2600 / 260)) / R) < 1e-9);
  assert.match(performance(bldc, { speed: 2600 }).how, /resistance/);
});

test('without a resistance, the torque falls in a straight line to nothing at Kv times V, said to be an estimate', () => {
  // the same motor as a rule set of your own, with no resistance in it
  const rules = Object.fromEntries(
    Object.entries(bldc.figures)
      .filter(([k]) => k !== 'resistance')
      .map(([k, f]) => [k, { ...f }]),
  );
  const mine = motorModel({ name: 'mine', rules });
  const p = performance(mine, { speed: 1560 });
  assert.ok(Math.abs(p.motor.torque - kt * 0.6 * 0.5) < 1e-9, 'half way to no-load, half the torque');
  assert.match(p.how, /estimate/);
  assert.ok(p.rests.includes('estimate'));
});
