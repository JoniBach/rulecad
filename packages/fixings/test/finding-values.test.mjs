// fixings' strength checks work out their numbers, then a verdict, then the sentence (issue #479, review findings
// cq-hardware-3 and cq-cad-assemblies-frames-5). Each check's values and code are held here to hand sums, so that a
// formula is checked without reading the message; and every finding of the cases in finding-values.cases.mjs, its
// level, code, values and text, is held to finding-values.fixture.json, recorded before the checks were cut up, so
// that no message moved when they were. (Its PLA figures were recorded again when the pla set took edition V3.0 of the
// maker's sheet, issue #1101: only figures that rest on PLA's strengths and modulus moved.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CASES, WANT } from './finding-values.cases.mjs';
import { stripping, preload, seating, screwLoad, printedBoltModel, holeModel, DEFAULTS } from '../fixings.mjs';
import { load as loadFixings } from '@rulecad/fixings';
import { absClose } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

const FIXTURE = JSON.parse(fs.readFileSync(new URL('./finding-values.fixture.json', import.meta.url), 'utf8'));
const codes = (r) => r.findings.map((f) => [f.code, f.level]);
const valuesOf = (r, code) => r.findings.find((f) => f.code === code)?.values;

// The figures the hand sums read: an M3 screw of class 8.8 (proof stress 580 MPa, stress area π/4 (d - 0.9382 P)²),
// PLA across its layers (31 MPa), shear at the strength over √3, the nut factor 0.2
const M3 = { d: 3, P: 0.5, proof: 580 },
  M3area = (Math.PI / 4) * (M3.d - 0.9382 * M3.P) ** 2,
  M3proof = M3area * M3.proof,
  PLA = 31,
  SHEAR = DEFAULTS.shear_ratio.value,
  K = DEFAULTS.nut_factor.value;

test('every case gives the findings recorded before the checks were cut up: level, code, values and text', () => {
  assert.deepEqual(Object.keys(FIXTURE).sort(), CASES.map(([name]) => name).sort(), 'the cases and the fixture');
  for (const [name, run] of CASES)
    assert.deepEqual(
      run().findings.map(({ level, code, values, text }) => ({ level, code, values, text })),
      FIXTURE[name],
      name,
    );
});

test('stripping: the shear area, the load that strips, the margin on the proof load, by hand', () => {
  const r = stripping('M3', { depth: 6, material: 'pla' }),
    area = 0.875 * Math.PI * M3.d * 6,
    shear = SHEAR * PLA,
    strip = area * shear;
  assert.deepEqual(codes(r), [
    ['stripping.load', 'info'],
    ['stripping.margin', 'info'],
  ]);
  const load = valuesOf(r, 'stripping.load'),
    margin = valuesOf(r, 'stripping.margin');
  absClose(load.area, area, 0.005, 'area');
  absClose(load.shear, shear, 0.005, 'shear');
  absClose(load.strip, strip, 0.05, 'strip');
  assert.equal(load.share, null);
  absClose(margin.proof, M3proof, 0.05, 'proof');
  absClose(margin.margin, strip / M3proof, 0.005, 'margin');
  absClose(margin.depthFor, 6 / (strip / M3proof), 0.05, 'depthFor');
  // a 2.9 mm hole leaves a tooth (3 - 2.9) / 2 = 0.05 mm deep of the standard's 5/8 √3/2 P (0.271 mm, to the micron):
  // under the overlap asked
  const h = stripping('M3', { depth: 6, material: 'pla', hole: 2.9 }),
    share = 0.05 / +((5 / 8) * (Math.sqrt(3) / 2) * M3.P).toFixed(3);
  assert.deepEqual(
    codes(h).map(([c]) => c),
    ['stripping.load', 'stripping.hole', 'stripping.margin'],
  );
  assert.equal(codes(h)[1][1], 'warn');
  absClose(valuesOf(h, 'stripping.hole').share, share, 0.005, 'share');
  absClose(valuesOf(h, 'stripping.load').strip, strip * share, 0.1, 'strip in the hole');
  // a load held: the margin is the strip over the load, its verdict against fixings.load_margin
  for (const [pull, level] of [
    [300, 'pass'],
    [400, 'warn'],
    [700, 'fail'],
  ]) {
    const s = stripping('M3', { depth: 6, material: 'petg', load: pull }),
      held = valuesOf(s, 'stripping.held');
    assert.equal(s.findings.at(-1).level, level, `${pull} N`);
    absClose(held.margin, s.strip / pull, 0.005, `margin at ${pull} N`);
    assert.equal(held.want, WANT);
  }
});

test('preload: the clamp force from T = K d F and its share of the proof load, by hand', () => {
  const r = preload('M3', { torque: 500 });
  assert.deepEqual(codes(r), [
    ['preload.force', 'info'],
    ['preload.proof', 'pass'],
  ]);
  absClose(valuesOf(r, 'preload.force').force, 500 / (K * M3.d), 0.05, 'force');
  assert.equal(valuesOf(r, 'preload.force').K, K);
  absClose(valuesOf(r, 'preload.proof').share, 500 / (K * M3.d) / M3proof, 0.0005, 'share');
  absClose(valuesOf(r, 'preload.proof').proof, M3proof, 0.05, 'proof');
  // past 90% of proof warns, past all of it fails
  for (const [torque, level] of [
    [1700, 'warn'],
    [2000, 'fail'],
  ])
    assert.equal(preload('M3', { torque }).findings[1].level, level, `${torque} N·mm`);
});

test('seating: the bearing ring under the head, the pressure on it, against half the strength, by hand', () => {
  // an M3 cap head bears on its face, dw; the clearance hole is as holeModel draws it
  const r = seating('M3', { material: 'pla', force: 300 }),
    v = valuesOf(r, 'seating.pressure'),
    hole = holeModel('M3', { kind: 'clearance' }).diameter,
    area = (Math.PI / 4) * (r.bearing ** 2 - hole ** 2);
  absClose(v.area, area, 0.005, 'area');
  absClose(v.pressure, 300 / area, 0.05, 'pressure');
  assert.equal(v.limit, PLA);
  assert.equal(v.force, 300);
  // over half the strength warns, over all of it fails, under half passes
  assert.equal(r.findings[0].level, 300 / area > PLA / WANT ? 'warn' : 'pass');
  assert.equal(seating('M3', { material: 'pla', force: 150 }).findings[0].level, 'pass');
  assert.equal(seating('M3', { material: 'pla', force: 1000 }).findings[0].level, 'fail');
  // the most it takes: the strength over the ring, and the torque for it
  absClose(r.most.force, PLA * area, 0.05, 'most');
  absClose(r.most.torque, K * M3.d * PLA * area, 0.5, 'most torque');
});

test("screwLoad: the screw's, the thread's and the slip's margins, by hand", () => {
  const r = screwLoad('M3', { tension: 0, shear: 30, depth: 6, material: 'pla' }),
    v = valuesOf(r, 'screwLoad.margin'),
    strip = 0.875 * Math.PI * M3.d * 6 * SHEAR * PLA;
  assert.deepEqual(
    codes(r).map(([c]) => c),
    ['screwLoad.margin', 'screwLoad.slip'],
  );
  absClose(v.strip, strip, 0.05, 'strip');
  // the preload is what leaves the thread fixings.load_margin times it, to ten N·mm of torque
  assert.ok(v.preload <= strip / WANT + 1e-9, `${v.preload} over ${strip / WANT}`);
  absClose(v.thread, strip / v.preload, 0.005, 'thread margin');
  // the screw: (F + k T)² + 3 (k S)² = P², T = 0 here, so k = √(P² - F²) / (√3 S)
  absClose(v.screw, Math.sqrt(v.proof ** 2 - v.preload ** 2) / (Math.sqrt(3) * 30), 0.005, 'screw margin');
  assert.equal(v.margin, Math.min(v.screw, v.thread));
  const slip = valuesOf(r, 'screwLoad.slip'),
    mu = DEFAULTS.clamp_friction.value;
  absClose(slip.slip, (mu * v.preload) / 30, 0.005, 'slip');
  // the level: under 1 fails, under the margin asked warns
  for (const [tension, level] of [
    [350, 'pass'],
    [600, 'warn'],
    [1000, 'fail'],
  ])
    assert.equal(screwLoad('M3', { tension, depth: 5, material: 'pla' }).findings[0].level, level, `${tension} N`);
});

test('printedBoltModel: the breaking load is the least of the three, and the margin on a pull is over it', () => {
  const b = printedBoltModel('M8x20 hex printed', { load: 800 }),
    s = valuesOf(b, 'bolt.strength'),
    l = valuesOf(b, 'bolt.load');
  assert.equal(s.breaking, Math.min(s.tension, s.strip, s.head));
  assert.equal(
    s.governs,
    ['tension', 'strip', 'head'].find((k) => s[k] === s.breaking),
  );
  absClose(l.margin, s.breaking / 800, 0.005, 'margin');
  assert.equal(b.findings.find((f) => f.code === 'bolt.load').level, l.margin >= WANT ? 'pass' : 'warn');
});
