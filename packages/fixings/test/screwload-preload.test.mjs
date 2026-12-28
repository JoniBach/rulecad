// screwLoad with no torque given: the preload it recommends leaves a printed thread fixings.load_margin times the
// preload and the pull, so never more than half the thread's estimated stripping load (issue #372, review finding
// fixings-1: it used to recommend 97 to 99% of the stripping load, and pass)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screwLoad, DEFAULTS } from '../fixings.mjs';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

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

test('M3 in PLA 6 mm deep with no pull, by hand: 999.9 N to strip, so 500 N at most, 290 N·mm (483.3 N) at K = 0.2', () => {
  // the thread: 0.875 π 3 × 6 = 49.48 mm² at 35 / √3 = 20.21 MPa (pla.strength_z, the weaker way of the print) strips
  // at 999.9 N; over 2, 499.9 N; T = K d F = 0.2 × 3 × 499.9 = 299.96 N·mm, rounded down to 290 N·mm, which clamps
  // with 0.29 / 0.0006 = 483.3 N
  const r = screwLoad('M3', { tension: 0, shear: 30, depth: 6, material: 'pla' });
  assert.equal(r.strip, 999.9);
  assert.deepEqual(r.preload, { force: 483.3, torque: 290, given: false });
  assert.equal(r.margins.thread, 2.07); // 999.9 / 483.3
});

test('the seat under the head is held to fixings.load_margin as well', () => {
  const r = screwLoad('M3', { tension: 0, shear: 0, end: 'nut', most: 600 });
  assert.ok(r.preload.force <= 600 / want + 1e-9, `a preload of ${r.preload.force} N against a seat that takes 600 N`);
});

test('the thread margin counts the preload: a torque that clamps with nearly the stripping load is not a pass', () => {
  // 595 N·mm clamps with 991.7 N, of the 999.9 N the thread strips at: with 1 N of pull, 999.9 / 992.7 = 1.01 times
  const r = screwLoad('M3', { tension: 1, shear: 30, depth: 6, material: 'pla', torque: 595 });
  assert.equal(r.preload.force, 991.7);
  assert.equal(r.margins.thread, 1.01);
  assert.equal(r.governs, 'thread');
  assert.equal(r.findings[0].level, 'warn');
  assert.match(r.findings[0].text, /1\.01 times the preload and this pull together/);
  // with no pull at all the thread still carries the preload
  const still = screwLoad('M3', { tension: 0, depth: 6, material: 'pla', torque: 595 });
  assert.equal(still.margins.thread, 1.01);
  assert.equal(still.findings[0].level, 'warn');
});
