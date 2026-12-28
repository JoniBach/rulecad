// What the motors package says matches what it does (issue #533, from the November 2026 review's finding
// gears-motors-13): powerBudget took a duty and the supply check ignored it without saying so, setting() with no
// driver was a TypeError, a NaN showed as null, and the README gave a D-bore 4.8 mm over its flat where the code gives 4.7.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { motorModel, boreModel, powerBudget, setting, driver } from '@rulecad/motors';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

test('powerBudget sizes the supply for everything drawing at once, and gives the average by duty beside it', () => {
  const heater = [{ name: 'heater', watts: 100, duty: 0.1 }];
  const r = powerBudget(heater, { voltage: 24, current: 2 });
  // 100 W is drawn whenever the heater is on, so 48 W of supply is short however seldom that is
  assert.equal(r.findings[0].level, 'fail');
  assert.ok(Math.abs(r.average - 10) < 1e-9, `average ${r.average}`);
  assert.match(r.findings[0].text, /10 W on average/);
  assert.match(r.findings[0].text, /everything drawing at once/);
  // the supply-wide duty is each part's unless it gives its own
  const both = powerBudget(
    [
      { name: 'a', watts: 10 },
      { name: 'b', watts: 10, duty: 1 },
    ],
    { voltage: 12, duty: 0.5 },
  );
  assert.ok(Math.abs(both.average - 15) < 1e-9);
  for (const duty of [-0.1, 1.5, NaN, '0.5'])
    assert.throws(() => powerBudget(heater, { voltage: 24, duty }), /powerBudget: duty is the share of the time/);
  assert.throws(
    () => powerBudget([{ name: 'h', watts: 10, duty: 2 }], { voltage: 24 }),
    /powerBudget: h: duty is the share of the time/,
  );
});

test("setting refuses a driver that isn't one, by name", () => {
  assert.throws(() => setting(undefined, 1), /setting: give a driver, as driver\('a4988'\) gives it \(got nothing\)/);
  assert.throws(() => setting({}, 1), /setting: give a driver/);
  assert.ok(setting(driver('a4988'), 1).vref > 0);
});

test('a NaN figure is shown as NaN', () => {
  assert.throws(() => boreModel(motorModel('nema17'), { depth: NaN }), /got NaN/);
});

test("the README's D-bore is the one boreModel gives", () => {
  const hub = boreModel(motorModel('nema17'), { depth: 8 }),
    readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, new RegExp(`a D-bore ${hub.diameter} mm across and\\s+${hub.across} mm over its flat`));
});
