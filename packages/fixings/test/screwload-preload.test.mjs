// screwLoad with no torque given: the preload it recommends leaves a printed thread fixings.load_margin times the
// preload and the pull, so never more than half the thread's estimated stripping load (issue #372, review finding
// fixings-1: it used to recommend 97 to 99% of the stripping load, and pass)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screwLoad, DEFAULTS } from '../fixings.mjs';

const want = DEFAULTS.load_margin.value;

test('the recommended preload is at most the stripping load over fixings.load_margin, for M3 in PLA 6 mm deep and PETG 8 mm deep', () => {
  for (const [material, depth] of [
    ['pla', 6],
    ['petg', 8],
  ])
    for (const tension of [0, 1, 5, 50]) {
      const r = screwLoad('M3', { tension, shear: 30, depth, material }),
        at = `M3 in ${material} ${depth} mm deep, ${tension} N of pull`;
      assert.equal(r.preload.given, false, at);
      assert.ok(
        r.preload.force <= r.strip / want + 1e-9,
        `${at}: a preload of ${r.preload.force} N is over ${r.strip} N / ${want}`,
      );
      assert.ok(
        r.preload.force + tension <= r.strip / want + 1e-9,
        `${at}: the preload and the pull together are over ${r.strip} N / ${want}`,
      );
      assert.ok(r.margins.thread >= want, `${at}: the thread is left ${r.margins.thread} times`);
      assert.match(r.findings[0].text, /the torque to tighten to/, at);
      assert.match(r.findings[0].text, /scatters by a quarter to a third/, at);
    }
});

test('M3 in PLA 6 mm deep with no pull, by hand: 1114.1 N to strip, so 557 N at most, 0.33 N·m (550 N) at K = 0.2', () => {
  // the thread: 0.875 π 3 × 6 = 49.48 mm² at 39 / √3 = 22.52 MPa strips at 1114.1 N; over 2, 557.05 N;
  // T = K d F = 0.2 × 0.003 × 557.05 = 0.334 N·m, rounded down to 0.33 N·m, which clamps with 0.33 / 0.0006 = 550 N
  const r = screwLoad('M3', { tension: 0, shear: 30, depth: 6, material: 'pla' });
  assert.equal(r.strip, 1114.1);
  assert.deepEqual(r.preload, { force: 550, torque: 0.33, given: false });
  assert.equal(r.margins.thread, 2.03); // 1114.1 / 550
});

test('the seat under the head is held to fixings.load_margin as well', () => {
  const r = screwLoad('M3', { tension: 0, shear: 0, end: 'nut', most: 600 });
  assert.ok(r.preload.force <= 600 / want + 1e-9, `a preload of ${r.preload.force} N against a seat that takes 600 N`);
});

test('the thread margin counts the preload: a torque that clamps with nearly the stripping load is not a pass', () => {
  // 0.66 N·m clamps with 1100 N, of the 1114.1 N the thread strips at: with 1 N of pull, 1114.1 / 1101 = 1.01 times
  const r = screwLoad('M3', { tension: 1, shear: 30, depth: 6, material: 'pla', torque: 0.66 });
  assert.equal(r.preload.force, 1100);
  assert.equal(r.margins.thread, 1.01);
  assert.equal(r.governs, 'thread');
  assert.equal(r.findings[0].level, 'warn');
  assert.match(r.findings[0].text, /1\.01 times the preload and this pull together/);
  // with no pull at all the thread still carries the preload
  const still = screwLoad('M3', { tension: 0, depth: 6, material: 'pla', torque: 0.66 });
  assert.equal(still.margins.thread, 1.01);
  assert.equal(still.findings[0].level, 'warn');
});
