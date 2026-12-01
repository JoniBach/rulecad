// cad's driver check passes a stepper's current to @rulecad/motors as the peak per coil (issue #406): a stepper sheet's
// rated current is per phase, and a TMC2209's trimmer sets the RMS, so the same motor on a TMC2209 used to be set 41%
// higher than on an A4988 or DRV8825.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motorModel } from '@rulecad/motors';
import { powerChecks } from '../lib/power.mjs';

function check(driverSet, spec = {}) {
  const out = [],
    s = {
      motion: { drives: [{ id: 'm1', model: motorModel('nema17'), spec: { driver: 'd1', ...spec } }] },
      objects: [{ id: 'd1', bought: { part: 'driver', set: driverSet } }],
      a: {},
    };
  powerChecks(s, (level, text, title, extra) => out.push({ level, text, ...extra }));
  return out.filter((x) => x.code === 'motor.driver');
}

test("a stepper's rated current is set as its peak, the same coil current on every driver", () => {
  const tmc = check('tmc2209'),
    drv = check('drv8825');
  const pass = (list) => list.find((x) => x.level === 'pass');
  assert.ok(pass(tmc) && pass(drv), JSON.stringify([tmc, drv]));
  assert.equal(pass(tmc).values.peak, 2);
  // the TMC2209's trimmer for 2 A peak, 1.41 A RMS, at 0.71 A RMS per volt
  assert.ok(Math.abs(pass(tmc).values.vref - Math.SQRT2 / 0.71) < 1e-9, `${pass(tmc).values.vref} V`);
  assert.match(pass(tmc).text, /for 2 A peak per coil \(1\.41 A RMS\)/);
  assert.match(pass(drv).text, /set the trimmer to 1 V for 2 A peak per coil \(/);
});

test("a drive's own current is the peak too, and a TMC2209 pushed past its trimmer fails", () => {
  const over = check('tmc2209', { current: 2.6 });
  assert.ok(
    over.some((x) => x.level === 'fail' && /2\.5 V/.test(x.text)),
    JSON.stringify(over),
  );
});
