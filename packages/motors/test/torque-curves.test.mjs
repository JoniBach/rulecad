// A motor's torque curve comes from one table, by its type (issue #486). performance() chose it by a chain of
// if (stepper) ... else if (dc) ... else if (servo) ... else (a brushless motor), so a motor of any other type was read
// as brushless and refused for want of a kv it was never going to have. TORQUE_CURVES holds one curve per type in
// MOTOR_TYPES, and a type with none is refused by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as motors from '../motors.mjs';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

// (by the module, not by name: a test of what the fault did still runs where these are missing)
const { MOTOR_TYPES, TORQUE_CURVES, motorModel, performance } = motors;

const KIT = ['nema17', 'nema14', '28byj48', 'n20', 'sg90', 'mg90s', 'bldc2204'];

test('every motor type has a torque curve, and every curve a type', () => {
  assert.deepEqual(Object.keys(TORQUE_CURVES), [...MOTOR_TYPES]);
  for (const t of MOTOR_TYPES) assert.equal(typeof TORQUE_CURVES[t], 'function', t);
  assert.ok(Object.isFrozen(TORQUE_CURVES) && Object.isFrozen(MOTOR_TYPES));
  // the kit's motors cover every type, and each curve gives a torque, a limit and how it was found
  const types = new Set();
  for (const name of KIT) {
    const m = motorModel(name),
      r = performance(m, { speed: 10 });
    types.add(m.type);
    assert.ok(Number.isFinite(r.motor.torque) && r.motor.torque >= 0, `${name}'s torque`);
    assert.ok(Number.isFinite(r.limit) && r.limit > 0, `${name}'s limit`);
    assert.equal(typeof r.how, 'string', `${name}'s how`);
  }
  assert.deepEqual([...types].sort(), [...MOTOR_TYPES].sort());
});

test('a motor of a type with no curve is refused by name, not read as a brushless motor', () => {
  const m = { ...motorModel('n20'), type: 'linear' };
  assert.throws(
    () => performance(m, { speed: 10 }),
    /^Error: performance: n20 is a "linear" motor, and there is no torque curve for one: give its type as stepper, dc, servo or brushless$/,
  );
  assert.throws(() => performance({ ...m, type: 'constructor' }, {}), /no torque curve/);
});
