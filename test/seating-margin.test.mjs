// fixings' seating() now holds a head's pressure to fixings.load_margin (issue #751), and its two callers in the kit
// already put that margin on seating()'s full-strength figures themselves: frames' seatLimit divides what the seat
// takes by it, and cad's fasten check reads seating()'s limit and applies its own rule (#639: half the strength
// passes, all of it warns, more fails). So the margin must not be applied twice: this holds the figures they read
// and the torques frames names where they were before the change, and checks that fixings' verdict and cad's rule
// agree on every seat the kit's examples tighten (M2, M3, M4 and M5 cap, button and hexagon heads on the plastics).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seating, fixingModel, DEFAULTS } from '@rulecad/fixings';
import { seatLimit } from '../packages/frames/fitting.mjs';

// (fixings, frames and motors load their rule sets when asked, issue #509: every one is loaded here, as cad loads them)
await Promise.all(['fixings', 'frames', 'motors'].map(async (p) => (await import(`@rulecad/${p}`)).load()));

const want = DEFAULTS.load_margin.value;

test("frames' seatLimit names the torques it did before seating() kept the margin", () => {
  // [torque N·m, what the seat takes N, takes a full tightening, clamp N, a full tightening N], as on main before #751; PLA's
  // are those times 31/35, its strength across its layers by the newer edition of its maker's sheet (#1101)
  const held = {
    'M3 cap pla': [0.09, 327.6, false, 150, 2188.4],
    'M3 cap pla washer': [0.26, 894.8, false, 433.333, 2188.4],
    'M3 cap petg': [0.07, 243.1, false, 116.667, 2188.4],
    'M5 cap pla': [0.4, 806.4, false, 400, 6169.4],
    'M5 cap pla washer': [0.83, 1671.2, false, 830, 6169.4],
    'M5 button pla': [0.54, 1096.3, false, 540, 6169.4],
    'M5 button petg washer': [0.61, 1239.9, false, 610, 6169.4],
    // aluminium takes a full tightening bare: a castor plate's seat then needs no washer
    'M3 cap al6061': [0.87, 2916.6, true, 1450, 2188.4],
  };
  for (const [key, figures] of Object.entries(held)) {
    const [thread, head, mat, washer] = key.split(' '),
      s = seatLimit(thread, head, mat, undefined, !!washer);
    assert.deepEqual([s.torque, s.takes, s.within, s.clamp, s.full], figures, key);
  }
});

test("the figures cad's seat check reads from seating() are what the seat takes at full strength", () => {
  // [limit MPa, bearing mm, area mm², force N, most, washer diameter mm]
  const held = {
    'M3 cap pla': [31, 5.07, 10.57, 2188.4, { force: 327.6, torque: 197, washerForce: 894.8, washerTorque: 537 }, 7],
    'M5 button pla': [
      31,
      8.74,
      35.36,
      6169.4,
      { force: 1096.3, torque: 1096, washerForce: 1671.2, washerTorque: 1671 },
      10,
    ],
    'M5 cap petg': [
      23,
      8.03,
      26.01,
      6169.4,
      { force: 598.3, torque: 598, washerForce: 1239.9, washerTorque: 1240 },
      10,
    ],
  };
  for (const [key, figures] of Object.entries(held)) {
    const [thread, head, material] = key.split(' '),
      s = seating(thread, { head, material });
    assert.deepEqual([s.limit, s.bearing, s.area, s.force, s.most, s.washer.diameter], figures, key);
  }
});

test("fixings and cad agree on every seat the kit's examples tighten", () => {
  const K = DEFAULTS.nut_factor.value;
  for (const thread of ['M2', 'M3', 'M4', 'M5'])
    for (const head of ['cap', 'button', 'hex'])
      for (const material of ['pla', 'petg', 'abs', 'asa']) {
        if (!fixingModel(thread).made.heads.includes(head)) continue;
        const at = `${thread} ${head} on ${material}`,
          takes = seating(thread, { head, material, force: 1 });
        // cad's rule (fasten.seat, #639) on the same pressure: half the strength passes, all of it warns, more fails
        for (const share of [0.3, 0.45, 0.6, 0.9, 1.1, 2]) {
          const s = seating(thread, { head, material, force: share * takes.most.force }),
            p = s.force / s.area,
            cad = p * want <= s.limit + 1e-6 ? 'pass' : p <= s.limit + 1e-6 ? 'warn' : 'fail';
          assert.equal(s.findings[0].level, cad, `${at} at ${share} of what its seat takes`);
        }
        // tightened to the torque frames (and cad) name for it, the seat passes in fixings too (frames names it in N·m,
        // fixings takes N·mm: issue #493)
        if (head === 'hex') continue; // (frames' seats are cap and button heads)
        for (const washer of [false, true]) {
          const f = seatLimit(thread, head, material, undefined, washer),
            s = seating(thread, { head, material, torque: f.torque * 1000 });
          assert.ok(f.torque > 0, `${at}: a torque is named`);
          assert.ok(
            washer ? s.washer.within : s.within,
            `${at}${washer ? ' on the washer' : ''}: ${f.torque} N·m is held to half the seat's take`,
          );
          if (!washer) assert.equal(s.findings[0].level, 'pass', `${at}: ${s.findings[0].text}`);
          assert.ok(Math.abs(f.Kd * 1000 - K * fixingModel(thread).major) < 1e-9);
        }
      }
});
