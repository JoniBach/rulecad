// A driver's current, said as peak or RMS and turned into each driver's own measure (issue #406, from the November 2026
// review's finding gears-motors-4: setting() read a current as peak on an A4988 or DRV8825 but as RMS on a TMC2209, so
// the same call drove 41% more coil current on a TMC2209, and a trimmer voltage past the 2.5 V its pin takes passed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { driver, setting } from '@rulecad/motors';
import { load as loadMotors } from '@rulecad/motors';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadMotors();

const fails = (r) => r.findings.filter((x) => x.level === 'fail');

test('a TMC2209 asked for 2 A RMS fails, naming the 2.5 V its trimmer pin takes', () => {
  const r = setting(driver('tmc2209'), { rms: 2 }),
    bad = fails(r);
  assert.ok(bad.length, 'it fails');
  assert.ok(
    bad.some((x) => x.code === 'motor.driver' && /2\.5 V/.test(x.text)),
    `the Vref ceiling is named: ${bad.map((x) => x.text).join(' | ')}`,
  );
  // 2 A RMS is 2.83 A peak, past the module's own 2.8 A
  assert.ok(bad.some((x) => /2\.8 A/.test(x.text) && /peak/.test(x.text)));
  // and exactly at its cooled 2 A RMS, so that limit is not what fails
  assert.equal(r.rms, 2);
  assert.ok(!bad.some((x) => /with cooling/.test(x.text)), bad.map((x) => x.text).join(' | '));
});

test('the same peak current on an A4988 and a TMC2209 sets the same coil current', () => {
  const a = setting(driver('a4988'), { peak: 1.2 }),
    t = setting(driver('tmc2209'), { peak: 1.2 });
  assert.equal(a.peak, 1.2);
  assert.equal(t.peak, 1.2);
  // read back through each driver's own formula: the A4988's limit is a peak, the TMC2209's an RMS
  const aPeak = a.vref * driver('a4988').gain,
    tPeak = t.vref * driver('tmc2209').gain * Math.SQRT2;
  assert.ok(Math.abs(aPeak - tPeak) < 1e-9, `${aPeak} A against ${tPeak} A`);
  assert.ok(Math.abs(aPeak - 1.2) < 1e-9);
});

test('a bare number is the peak, on every driver', () => {
  for (const name of ['a4988', 'drv8825', 'tmc2209']) {
    const d = driver(name);
    assert.deepEqual(setting(d, 1).vref, setting(d, { peak: 1 }).vref, name);
    assert.ok(Math.abs(setting(d, { rms: 1 }).vref - setting(d, { peak: Math.SQRT2 }).vref) < 1e-12, name);
  }
  // on a TMC2209 the trimmer for 1 A peak is 1/√2 of what it was when a bare number meant RMS
  assert.ok(Math.abs(setting(driver('tmc2209'), 1).vref - Math.SQRT1_2 / 0.71) < 1e-9);
});

test("the heat limits are read in the driver's own measure", () => {
  // the TMC2209's 1.2 A without a heat sink is RMS: 1.6 A peak is 1.13 A RMS, inside it; 1.8 A peak is 1.27 A RMS, past it
  assert.equal(setting(driver('tmc2209'), { peak: 1.6 }).findings.length, 0);
  const warm = setting(driver('tmc2209'), { peak: 1.8 }).findings;
  assert.equal(warm.length, 1);
  assert.equal(warm[0].level, 'warn');
  // the A4988's 1 A is its peak limit: 0.8 A RMS is 1.13 A peak, past it
  assert.equal(setting(driver('a4988'), { rms: 0.8 }).findings[0].level, 'warn');
});

test('a current asked two ways, or neither, or not above 0, is refused', () => {
  assert.ok(fails(setting(driver('drv8825'), { peak: 2.2 })).length === 0, 'the DRV8825 at its cooled 2.2 A is fine');
  assert.throws(() => setting(driver('a4988'), { peak: 1, rms: 1 }), /peak or rms, not both/);
  assert.throws(() => setting(driver('a4988'), {}), /\{ peak \} or \{ rms \}/);
  assert.throws(() => setting(driver('a4988'), { rms: -1 }), /above 0 A/);
  assert.throws(() => setting(driver('a4988'), '1'), /above 0 A/);
  // a variant's sense resistor moves the current the ceiling stands for, not the ceiling
  const green = driver('a4988', { variant: 'pre-2017-green' });
  assert.equal(green.vrefMax, 4);
});
