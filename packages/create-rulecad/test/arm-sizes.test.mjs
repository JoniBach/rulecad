// create-rulecad's drawing arm at every sheet it offers: each printed part checks with no warning and no failure, and
// the figures that follow the links (the motors' torques, the links' bend, the description) are worked out from its
// own links, not left at the A5 arm's (#429).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// cad's cache key (packages/cad/lib/cache-file.mjs) for every cad this starts: the tests' own, in the system's temporary
// folder, never the user's in ~/.config/rulecad (as scripts/test.mjs and packages/cad/test/helpers.mjs set it)
process.env.CAD_CACHE_KEY ||= path.join(os.tmpdir(), 'rulecad-test-key', 'cache-key');

const CREATE = fileURLToPath(new URL('../index.mjs', import.meta.url)),
  CAD = fileURLToPath(new URL('../../cad/bin/cad.mjs', import.meta.url)),
  MODULES = fileURLToPath(new URL('../../../node_modules', import.meta.url));
// Every part at every sheet is about thirty checks of 6 to 16 s: that runs nightly and on release pull requests
// (RULECAD_SLOW_TESTS=1, CONTRIBUTING.md); each push checks the parts whose shape the sheet or this issue changed.
const SLOW = {
  skip: process.env.RULECAD_SLOW_TESTS
    ? false
    : 'one of the slowest tests: it runs nightly and on release pull requests (RULECAD_SLOW_TESTS=1 runs it here)',
};
const SHEETS = ['a5', 'a4'];
// The arm's printed parts (pen, speck and horn are references: a bought pen, a point, the servo's own horn)
const PRINTED = [
  'base',
  'bridge',
  'clip',
  'forearm',
  'holder',
  'housing',
  'output',
  'planet',
  'spindle',
  'sun',
  'upper',
];

function make(root, sheet) {
  const dir = path.join(root, sheet);
  execFileSync(process.execPath, [CREATE, dir, '--no-install', '--machine', 'arm', '--sheet', sheet], {
    encoding: 'utf8',
  });
  return dir;
}
const rulesOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'rules/arm.json'), 'utf8')).rules;

// And one warning more, of one part: the pen holder prints in PETG in a PLA project, and the kit has measured an M3 pilot
// in PLA only, so the check says to try the clamp's screw before trusting its hole (issue #995). It asks to be measured
// too: cad measured x1c.pilot_m3_petg settles it
const pilotInPetg = (part, x) =>
  part === 'holder' && x.code === 'hole.material' && /^x1c\.pilot_m3 does not name petg/.test(x.text);
// What a part's check says that is not a pass. A fresh arm's figures are estimates until the bench measures them, so
// rules.estimate warns on every part that reads one (switch_pitch, x1c.press): that is the arm asking to be measured,
// not a fault in the part, and it is the only warning let through but the holder's own, above.
function faults(dir, part, project = 'arm') {
  const r = JSON.parse(
    execFileSync(process.execPath, [CAD, 'check', `${project}/${part}`, '--json'], {
      cwd: dir,
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    }),
  );
  assert.ok(r.findings, JSON.stringify(r.error ?? r));
  return r.findings
    .filter((x) => (x.level === 'fail' || x.level === 'warn') && x.code !== 'rules.estimate' && !pilotInPetg(part, x))
    .map((x) => `${part}: ${x.level} ${x.code}: ${x.text}`);
}
function checkParts(parts) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'create-arm-sizes-'));
  try {
    const found = [];
    for (const sheet of SHEETS) {
      const dir = make(root, sheet);
      fs.symlinkSync(MODULES, path.join(dir, 'node_modules'), 'junction'); // stands in for npm install
      for (const part of parts(sheet)) found.push(...faults(dir, part).map((x) => `${sheet} ${x}`));
    }
    assert.deepEqual(found, [], 'every part prints with no support and no warning');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("the arm's figures follow its sheet: the torques and the links' bend from its own links, the sheet in its description", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'create-arm-sizes-'));
  try {
    const a5 = rulesOf(make(root, 'a5')),
      a4dir = make(root, 'a4'),
      a4 = rulesOf(a4dir);
    // The A5 arm's figures are the template's, as written by hand in machines/arm/rules/arm.json
    const template = JSON.parse(
      fs.readFileSync(fileURLToPath(new URL('../machines/arm/rules/arm.json', import.meta.url)), 'utf8'),
    ).rules;
    assert.deepEqual(a5, template, 'an A5 arm keeps the template rules as they are');
    assert.equal(a5.shoulder_torque.value, 0.22);
    assert.equal(a5.elbow_torque.value, 0.08);
    assert.equal(a5.deflection.value, 0.02);
    // The A4 arm (upper 195, forearm 165 mm), by hand. Shoulder: the pen's 0.3 N at the far corner, hypot(70 + 210,
    // 297 / 2) = 316.9 mm, 0.095 N m; the A5 arm's 0.024 kg m2 times ((195 + 165) / 275)³ = 2.243, 0.0538 kg m2, at
    // 500 mm/s2 over 316.9 mm (1.578 rad/s2), 0.085 N m; the band's 0.1 N m: 0.280. Elbow: 0.3 N x 0.165 m = 0.0495,
    // 0.0006 x (165 / 115)³ = 2.954, 0.00177 kg m2 x 500 / 165 = 0.0054, and 0.04: 0.0949, so 0.09. Bend: 0.02 mm x
    // 2.954 = 0.059 (the forearm's, a cantilever's, by its length cubed).
    const far = Math.hypot(70 + 210, 297 / 2),
      shoulder = 0.3 * (far / 1000) + 0.024 * (360 / 275) ** 3 * (500 / far) + 0.1,
      elbow = 0.3 * 0.165 + 0.0006 * (165 / 115) ** 3 * (500 / 165) + 0.04;
    assert.equal(a4.upper.value, 195);
    assert.equal(a4.fore.value, 165);
    assert.equal(a4.shoulder_torque.value, +shoulder.toFixed(2));
    assert.equal(a4.shoulder_torque.value, 0.28);
    assert.equal(a4.elbow_torque.value, +elbow.toFixed(2));
    assert.equal(a4.elbow_torque.value, 0.09);
    assert.equal(a4.deflection.value, +(0.02 * (165 / 115) ** 3).toFixed(3));
    assert.equal(a4.deflection.value, 0.059);
    // each says what it rests on: the A4 arm's own links and corner, not the A5's
    assert.match(a4.shoulder_torque.rule, /drag at 317 mm/);
    assert.match(a4.shoulder_torque.source, /0\.317 m[^]*times 2\.24 for these links[^]*at 317 mm/);
    assert.match(a4.elbow_torque.rule, /drag at 165 mm/);
    assert.match(a4.elbow_torque.source, /0\.165 m[^]*times 2\.95 for these links/);
    assert.match(a4.deflection.source, /\(165 \/ 115\) cubed = 2\.95/);
    assert.match(a4.sheet_w.rule, /^An A4 sheet's long side/);
    for (const r of [a4.shoulder_torque, a4.elbow_torque, a4.deflection])
      assert.doesNotMatch(`${r.rule} ${r.source}`, /242 mm|115 mm\)|0\.115 m/, 'no A5 figure left');
    const asm = JSON.parse(fs.readFileSync(path.join(a4dir, 'projects/arm/assemblies/arm.json'), 'utf8'));
    assert.match(asm.description, /an A4 sheet in front of it/);
    assert.equal(asm.task.sheet.size, 'a4');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('--sheet a6 is refused, saying why and what to do instead, and leaves no folder behind', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'create-arm-sizes-'));
  try {
    for (const sheet of ['a6', 'A6'])
      assert.throws(
        () =>
          execFileSync(
            process.execPath,
            [CREATE, path.join(root, 'small'), '--no-install', '--machine', 'arm', '--sheet', sheet],
            {
              stdio: 'pipe',
            },
          ),
        (e) =>
          /--sheet a6 is too small for this arm: its forearm would be 80 mm, too short to hold the pen holder clear of the elbow and to carry the elbow switch's flag\. An A6 sheet fits inside the A5 arm's reach: make that one \(--sheet a5\)/.test(
            String(e.stderr),
          ),
      );
    assert.ok(!fs.existsSync(path.join(root, 'small')), 'nothing written');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the parts the sheet or the arm's printing changes print clean at every sheet: sun, planet, forearm, upper arm", () =>
  // the sun and the planet are the same at every sheet: checked once
  checkParts((sheet) => (sheet === 'a5' ? ['sun', 'planet', 'forearm', 'upper'] : ['forearm', 'upper'])));

// The leg's template carries the same sun and planet as the arm (copies, not shared files), and its shin the same four
// screw-head seats round the same bolt circle as the forearm: they print clean too
test("the leg's sun, planet and shin print clean, as the arm's do", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'create-arm-sizes-'));
  try {
    const dir = path.join(root, 'leg');
    execFileSync(process.execPath, [CREATE, dir, '--no-install', '--machine', 'leg'], { encoding: 'utf8' });
    fs.symlinkSync(MODULES, path.join(dir, 'node_modules'), 'junction'); // stands in for npm install
    const found = ['sun', 'planet', 'shin'].flatMap((part) => faults(dir, part, 'leg'));
    assert.deepEqual(found, [], 'each prints with no support and no warning');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('every printed part of the arm prints clean at every sheet', SLOW, () => checkParts(() => PRINTED));
