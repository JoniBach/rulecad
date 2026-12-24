// A changed motor figure is checked before it is used (issue #406, from the November 2026 review's finding
// gears-motors-6: negative, NaN and string figures went into performance() and came out as nonsense torques).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motorModel, performance } from '@rulecad/motors';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

test('a negative, NaN or text figure where a number belongs is refused, naming the figure and the value', () => {
  assert.throws(
    () => motorModel('nema17', { holding_torque: -0.5 }),
    /holding_torque is a number above 0 N m \(got -0\.5\)/,
  );
  assert.throws(() => motorModel('nema17', { inductance: NaN }), /inductance .*got NaN/);
  assert.throws(() => motorModel('nema17', { holding_torque: '0.5' }), /holding_torque .*got "0\.5"/);
  assert.throws(() => motorModel('nema17', { body_length: -5 }), /body_length .*got -5/);
  assert.throws(() => motorModel('nema17', { rated_current: Infinity }), /rated_current/);
  assert.throws(
    () => motorModel('nema17', { holding_torque: { value: -1, kind: 'measured', source: 'a spring balance' } }),
    /holding_torque .*got -1/,
  );
});

test('a figure that is a word takes only a word it knows', () => {
  assert.throws(
    () => motorModel('nema17', { body_shape: 'oval' }),
    /body_shape is one of square, round, box \(got "oval"\)/,
  );
  assert.throws(() => motorModel('nema17', { mount_pattern: 3 }), /mount_pattern .*got 3/);
  assert.throws(() => motorModel('nema17', { mount_hole_thread: 'M3.5' }), /mount_hole_thread .*got "M3\.5"/);
  // a motor's type is named from the motor types alone, not the bearing types the vocabulary shares the word with
  assert.throws(
    () => motorModel('nema17', { type: 'linear' }),
    /type is stepper, dc, servo or brushless \(got "linear"\)/,
  );
});

test('good changes still go through', () => {
  const m = motorModel('nema17', { holding_torque: 0.5, body_length: 40, mount_hole_thread: 'M4' });
  assert.equal(m.figures.holding_torque.value, 0.5);
  assert.equal(m.body.length, 40);
  assert.ok(performance(m).output.torque > 0);
  // a length of 0 is a part that is not there
  assert.equal(motorModel('nema17', { boss_height: 0 }).boss.height, 0);
  assert.equal(motorModel('nema17', { shaft_flats: 0 }).shaft.flats, 0);
  assert.equal(
    motorModel('nema17', { holding_torque: { value: 0.38, kind: 'measured', source: 'hung a weight on an arm' } })
      .figures.holding_torque.kind,
    'measured',
  );
});
