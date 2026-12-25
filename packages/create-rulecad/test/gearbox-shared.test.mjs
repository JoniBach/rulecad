// The planetary gearbox at every joint of the arm and the leg is one set of parts and one rule set (issue #476): kept
// once, in examples/bench/gearbox/objects/ and examples/bench/rules/gearbox.json, and copied by
// packages/create-rulecad/scripts/machines.mjs into the bench's arm and leg and into the template machines. Before it,
// the same gearbox was four copies (the arm's and the leg's, on the bench and in the templates), its parts differing
// only in the name of the machine's rule set (arm.plate, leg.plate), so every fix to it needed four edits.
//
// Held here: every copy is the one copy word for word, the parts read no machine's own rule set (so one file serves
// both), and the parts built from the shared files are the shapes they were before the move, volume and size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// cad's cache key for the cad this starts: the tests' own, as test.mjs and packages/cad/test/helpers.mjs set it
process.env.CAD_CACHE_KEY ||= path.join(os.tmpdir(), 'rulecad-test-key', 'cache-key');

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const CREATE = fileURLToPath(new URL('../index.mjs', import.meta.url));
const CAD = fileURLToPath(new URL('../../cad/bin/cad.mjs', import.meta.url));
const MODULES = path.join(REPO, 'node_modules');
const GEARBOX = 'examples/bench/gearbox/objects';
const text = (file) => fs.readFileSync(path.join(REPO, file), 'utf8').replace(/\r\n/g, '\n');
const PARTS = fs
  .readdirSync(path.join(REPO, GEARBOX))
  .filter((f) => /\.(js|json)$/.test(f))
  .sort();
// Where each machine keeps its copy of the parts, and of the rule set
const PLACES = ['arm', 'leg'].flatMap((m) => [
  { objects: `examples/bench/projects/${m}/objects`, rules: 'examples/bench/rules' },
  {
    objects: `packages/create-rulecad/machines/${m}/projects/${m}/objects`,
    rules: `packages/create-rulecad/machines/${m}/rules`,
  },
]);

// Each printed part of the gearbox as it was before the move (cad export --stl in a fresh --machine arm workspace, at
// commit c888d58c): its volume in mm³ and its size in mm. The leg's were the same files but for the rule set's name,
// and built to the same figures. "sun:tip=11.7" is the elbow's and the knee's sun, set as the assemblies set it.
//
// Two volumes have moved since, the housing's and the output's, by one declared change (issue #881, in @rulecad/gears'
// change notes under "Printed sizes that moved"): a ring gear's rim is drawn to the print tolerance, as many points as
// keep its flats within 0.01 mm of its circle, where it had 96 whatever its size. The housing's fixed ring (rim 62 mm)
// has 124, its flats' middles 0.010 mm inside the circle where they were 0.017 mm; the output's (rim 66 mm) has 128,
// 0.010 mm where they were 0.018 mm. Over each ring's 8 mm that fills the rim out by 6.89 mm³ on the housing (24912.36
// before) and 8.55 mm³ on the output (22872.28 before), 0.03% of each: the rim's polygon alone predicts 6.90 and 8.54.
// Built before and after and cut every 0.05 mm of height, the two differ only on the rim's wall, by 0.018 mm at most:
// the teeth, the bores, the screws' holes, the posts, the feet and both parts' sizes are where they were, and every
// other part's STL is the same, byte for byte.
const BEFORE = {
  housing: { volume: 24919.25, size: [76.087, 85.999, 30] },
  sun: { volume: 2534.69, size: [20, 19.775, 16] },
  'sun:tip=11.7': { volume: 2538.8, size: [20, 19.775, 16] },
  planet: { volume: 4641.95, size: [22.906, 22.968, 16] },
  output: { volume: 22880.83, size: [66, 66, 13] },
  spindle: { volume: 6119.63, size: [48, 48, 15.6] },
  bridge: { volume: 10424.39, size: [76.086, 67.5, 7] },
  clip: { volume: 211.46, size: [10, 8, 3] },
};

test('the gearbox has its parts: housing, sun, planet, carrier, output, spindle, bridge and clip', () => {
  const names = [...new Set(PARTS.map((f) => f.replace(/\.(js|json)$/, '')))];
  assert.deepEqual(names, ['bridge', 'clip', 'housing', 'output', 'planet', 'speck', 'spindle', 'sun']);
  for (const n of names) assert.ok(PARTS.includes(`${n}.js`) && PARTS.includes(`${n}.json`), `${n}: its .js and .json`);
});

test("every machine's gearbox is the one copy, word for word, and so is its rule set", () => {
  const differ = [];
  for (const p of PLACES) {
    for (const f of PARTS) if (text(`${p.objects}/${f}`) !== text(`${GEARBOX}/${f}`)) differ.push(`${p.objects}/${f}`);
    if (text(`${p.rules}/gearbox.json`) !== text('examples/bench/rules/gearbox.json'))
      differ.push(`${p.rules}/gearbox.json`);
  }
  assert.deepEqual(
    differ,
    [],
    `edit the gearbox in ${GEARBOX} (its rules in examples/bench/rules/gearbox.json) and run node packages/create-rulecad/scripts/machines.mjs, which copies it into the arm and the leg`,
  );
});

test("the gearbox's parts read no machine's own rule set, only the gearbox's, the printer's and the bearing's", () => {
  const found = [];
  for (const f of PARTS) {
    const t = text(`${GEARBOX}/${f}`);
    if (/(?<![\w.])(arm|leg)\.[a-z_]/.test(t.replace(/rules\/(arm|leg)\.json/g, '')))
      found.push(`${f}: names arm. or leg.`);
    if (f.endsWith('.json'))
      for (const u of JSON.parse(t).uses ?? [])
        if (!['x1c', 'gearbox', 'bearing-6800'].includes(u)) found.push(`${f}: uses ${u}`);
  }
  assert.deepEqual(
    found,
    [],
    "a figure that differs between the arm and the leg is the machine's: set it in the assembly",
  );
});

// The volume and size of a binary STL: the sum of the signed volumes of the tetrahedra from the origin to each facet
function measure(file) {
  const b = fs.readFileSync(file),
    n = b.readUInt32LE(80),
    lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  assert.equal(b.length, 84 + n * 50, `${file} is a binary STL`);
  let volume = 0;
  for (let i = 0; i < n; i++) {
    const p = [0, 1, 2].map((k) => [0, 1, 2].map((a) => b.readFloatLE(84 + i * 50 + 12 + k * 12 + a * 4)));
    for (const v of p)
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], v[a]);
        hi[a] = Math.max(hi[a], v[a]);
      }
    const [u, v, w] = p;
    volume +=
      (u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0])) /
      6;
  }
  return { volume, size: hi.map((h, a) => h - lo[a]) };
}

test("the gearbox's parts are the shapes they were before they were shared: the same volume and size", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gearbox-')),
    dir = path.join(root, 'arm');
  try {
    execFileSync(process.execPath, [CREATE, dir, '--no-install', '--machine', 'arm'], { encoding: 'utf8' });
    fs.symlinkSync(MODULES, path.join(dir, 'node_modules'), 'junction'); // stands in for npm install
    const moved = [];
    for (const [key, was] of Object.entries(BEFORE)) {
      const [part, set] = key.split(':'),
        out = path.join(dir, 'exports', 'arm');
      fs.rmSync(out, { recursive: true, force: true });
      execFileSync(process.execPath, [CAD, 'export', `arm/${part}`, '--stl', ...(set ? ['--set', set] : [])], {
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 300_000,
        killSignal: 'SIGKILL',
      });
      const [stl] = fs.readdirSync(out).filter((f) => f.endsWith('.stl'));
      assert.ok(stl, `${key}: exported`);
      const now = measure(path.join(out, stl));
      // (a print's shape moves by a tenth of a millimetre or more; these allow only rounding)
      if (Math.abs(now.volume - was.volume) > Math.max(0.05, was.volume * 1e-5))
        moved.push(`${key}: ${now.volume.toFixed(2)} mm³, was ${was.volume}`);
      now.size.forEach((s, a) => {
        if (Math.abs(s - was.size[a]) > 0.005) moved.push(`${key}: ${'xyz'[a]} ${s.toFixed(3)} mm, was ${was.size[a]}`);
      });
    }
    assert.deepEqual(moved, [], 'a part of the gearbox changed shape');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
