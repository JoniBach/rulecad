// create-rulecad's machines part by part, on every push: each printed part of the arm and of the leg checks with no
// failure and no warning, at every size the initializer offers that changes the part (#430). The whole assemblies
// (arm/arm and leg/stand, three to five minutes each, the leg's stand once nearly twenty) are checked from end to end
// nightly instead, in packages/create-rulecad/test.mjs (marked SLOW), and the stranger's own path, the packed package
// run through npm and installed with no link to this repository's modules, is test/fresh-install.sh's.
//
// Which sizes change a part: the initializer writes the same part files at every size and changes only the rule sets
// (rules/arm.json for --sheet, rules/leg.json for --robot), so a part changes with the size exactly when one of its
// resolved variables does (cad values). The part scripts read the rule sets through their variables, not directly.
// Each part is checked at the default size, and again at each other size where its values differ.
//
// test/arm-sizes.test.mjs checks the sun, the planet, the forearm and the upper arm at every sheet, and the leg's sun,
// planet and shin, on every push: they are left out here (SKIP), so that no part is checked twice on a push.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// cad's cache key (packages/cad/lib/cache-file.mjs) for every cad this starts: the tests' own, in the system's temporary
// folder, never the user's in ~/.config/rulecad (as scripts/test.mjs and packages/cad/test/helpers.mjs set it)
process.env.CAD_CACHE_KEY ||= path.join(os.tmpdir(), 'rulecad-test-key', 'cache-key');

const CREATE = fileURLToPath(new URL('../index.mjs', import.meta.url)),
  CAD = fileURLToPath(new URL('../../cad/bin/cad.mjs', import.meta.url)),
  MODULES = fileURLToPath(new URL('../../../node_modules', import.meta.url)),
  MACHINES = fileURLToPath(new URL('../machines/', import.meta.url));
const RUN = { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 8 * 60_000, killSignal: 'SIGKILL' };

// Each machine with parts: the sizes it offers (the first is the default) and the parts arm-sizes checks already
const MACHINE = {
  arm: {
    sizes: [
      ['--sheet', 'a5'],
      ['--sheet', 'a4'],
    ],
    skip: ['sun', 'planet', 'forearm', 'upper'],
  },
  // (and the heaviest robot the stand is checked for: leg.robot_mass, the quadruped)
  leg: {
    sizes: [
      ['--robot', '1.5'],
      ['--robot', '4.2'],
    ],
    skip: ['sun', 'planet', 'shin'],
  },
};

// The printed parts a machine carries: every object that is not a reference (a bought part, a point)
const printed = (machine) => {
  const dir = path.join(MACHINES, machine, 'projects', machine, 'objects');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))])
    .filter(([, o]) => o.role !== 'reference')
    .map(([name]) => name)
    .sort();
};

// cad's answer in JSON. A check that fails ends with status 1 and still answers: what it found is read either way, so
// that a part that fails is named with its findings, not as a command that failed
function cad(dir, ...a) {
  const r = spawnSync(process.execPath, [CAD, ...a, '--json'], { cwd: dir, ...RUN });
  try {
    return JSON.parse(r.stdout);
  } catch {
    assert.fail(`cad ${a.join(' ')}: status ${r.status ?? r.signal}\n${r.stdout}${r.stderr}`);
  }
}

// And one warning more, of one part: the pen holder prints in PETG in a PLA project, and the kit has measured an M3 pilot
// in PLA only, so the check says to try the clamp's screw before trusting its hole (issue #995). It asks to be measured
// too: cad measured x1c.pilot_m3_petg settles it
const pilotInPetg = (id, x) =>
  id === 'arm/holder' && x.code === 'hole.material' && /^x1c\.pilot_m3 does not name petg/.test(x.text);
// What a part's check says that is not a pass. A fresh machine's figures are estimates until its bench measures them, so
// rules.estimate warns on every part that reads one: that is the machine asking to be measured, not a fault in the
// part, and it is the only warning let through but the holder's own, above (as in test/arm-sizes.test.mjs).
function faults(dir, id) {
  const r = cad(dir, 'check', id);
  assert.ok(r.findings, JSON.stringify(r.error ?? r));
  return r.findings
    .filter((x) => (x.level === 'fail' || x.level === 'warn') && x.code !== 'rules.estimate' && !pilotInPetg(id, x))
    .map((x) => `${id}: ${x.level} ${x.code}: ${x.text}`);
}

for (const [machine, { sizes, skip }] of Object.entries(MACHINE))
  test(`--machine ${machine}: every printed part checks clean at every size offered that changes it`, () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'create-stranger-'));
    try {
      const all = printed(machine),
        parts = all.filter((p) => !skip.includes(p));
      assert.ok(parts.length >= 6, `${machine}'s printed parts: ${parts.join(', ')}`);
      const found = [],
        checked = [],
        changed = [];
      let first;
      for (const size of sizes) {
        const dir = path.join(root, size.join('').replace(/[^a-z0-9.]/gi, ''));
        execFileSync(process.execPath, [CREATE, dir, '--no-install', '--machine', machine, ...size], RUN);
        fs.symlinkSync(MODULES, path.join(dir, 'node_modules'), 'junction'); // stands in for npm install
        const values = Object.fromEntries(
          all.map((p) => [p, JSON.stringify(cad(dir, 'values', `${machine}/${p}`).values)]),
        );
        for (const p of all) {
          if (first && first[p] === values[p]) continue; // the same part as at the default size
          if (first) changed.push(`${p} ${size.join(' ')}`);
          if (skip.includes(p)) continue;
          checked.push(`${p} ${size.join(' ')}`);
          found.push(...faults(dir, `${machine}/${p}`).map((x) => `${size.join(' ')} ${x}`));
        }
        first ??= values;
      }
      assert.deepEqual(found, [], `every part prints with no support and no warning (checked: ${checked.join('; ')})`);
      // Every part once at the default size. The parts a size changes: the arm's two links on the A4 sheet, which
      // arm-sizes checks (so that a change to the sheet that reached another part would show here, and be checked);
      // the robot's weight changes no part, only what the stand carries (leg.stand_load, an assembly's check)
      for (const p of parts) assert.ok(checked.includes(`${p} ${sizes[0].join(' ')}`), `${p} checked`);
      assert.deepEqual(changed, machine === 'arm' ? ['forearm --sheet a4', 'upper --sheet a4'] : []);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
