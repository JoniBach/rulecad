// The Gerber and drill writer is tscircuit's circuit-json-to-gerber, copied into vendor/ as published (issue #456), so
// that installing pcb no longer brings the whole of tscircuit, which that package names as a required peer. These hold
// the copy to the published files, its imports to pcb's own dependencies, and what it writes to what it wrote before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { part, render, fabFiles } from '@rulecad/pcb';

const pcb = fileURLToPath(new URL('..', import.meta.url)),
  vendored = path.join(pcb, 'vendor', 'circuit-json-to-gerber'),
  pj = JSON.parse(fs.readFileSync(path.join(pcb, 'package.json'), 'utf8'));
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

// The files of circuit-json-to-gerber 0.0.113's tarball, as vendor/README.md lists them
const PUBLISHED = {
  LICENSE: 'a5f5fb24026081322e48c6de970de4300dbc516fcddf02468d74b3978909f156',
  'dist/index.js': '8762167672469f2dbc3b6f2184f74f4e3848670292eefa0569541947d19fe4db',
  'dist/chunk-QMCYEX4Y.js': '28f33321832e0bf9fc81e91e9854072dbdc307902c22a25efc79634c584dbf01',
};

test('the vendored writer is the published files, unchanged, and nothing else', () => {
  const found = fs
    .readdirSync(vendored, { recursive: true })
    .filter((f) => fs.statSync(path.join(vendored, f)).isFile());
  assert.deepEqual(found.map((f) => f.split(path.sep).join('/')).sort(), Object.keys(PUBLISHED).sort());
  for (const [f, hash] of Object.entries(PUBLISHED))
    assert.equal(sha256(fs.readFileSync(path.join(vendored, f))), hash, `${f} is as published`);
  const readme = fs.readFileSync(path.join(pcb, 'vendor', 'README.md'), 'utf8');
  for (const hash of Object.values(PUBLISHED)) assert.ok(readme.includes(hash), 'vendor/README.md lists each hash');
  assert.ok(pj.files.includes('vendor/'), 'and pcb publishes the folder');
});

test("everything the writer imports is one of pcb's dependencies, at the version it wrote the Gerbers with", () => {
  const code = Object.keys(PUBLISHED)
    .filter((f) => f.endsWith('.js'))
    .map((f) => fs.readFileSync(path.join(vendored, f), 'utf8'))
    .join('\n');
  const imported = new Set(
    [
      ...code.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s+["']([^"']+)["']/gm),
      ...code.matchAll(/import\(\s*["']([^"']+)["']/g),
    ]
      .map((m) => m[1])
      .filter((s) => !s.startsWith('.') && !s.startsWith('node:'))
      .map((s) => (s.startsWith('@') ? s.split('/').slice(0, 2).join('/') : s.split('/')[0])),
  );
  assert.ok(imported.size >= 5, `the imports were read: ${[...imported]}`);
  for (const name of imported) assert.ok(pj.dependencies[name], `${name}, which the writer imports, is a dependency`);
  // (the letters of silkscreen text: 0.0.27 draws i and l differently)
  assert.equal(pj.dependencies['@tscircuit/alphabet'], '^0.0.25');
  // (the alphabet's own package.json is found by walking up from where the writer's import of it resolves)
  const entry = createRequire(path.join(vendored, 'dist', 'index.js')).resolve('@tscircuit/alphabet');
  let dir = path.dirname(entry);
  while (!fs.existsSync(path.join(dir, 'package.json'))) dir = path.dirname(dir);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version, '0.0.25');
});

// A small board with every kind of thing the writer draws: pads, plated and bare holes, a track, the outline, and
// silkscreen text, both sides, with the letters whose shapes moved between the alphabet's versions
const board = () => ({
  center: { x: 0, y: 0 },
  width: 30,
  height: 20,
  thickness: 1.6,
  track: 0.3,
  parts: [part('R1', '0603', -6, 0), part('R2', '0603', 6, 0), part('J1', 'pinrow2', 0, 5)],
  traces: [{ from: ['R1', 'pin2'], to: ['R2', 'pin1'], width: 0.3, path: [] }],
  holes: [{ x: -12, y: -7, d: 2.2 }],
  silk: [
    { text: 'little list', x: 0, y: -6, size: 1.2, layer: 'top' },
    { text: 'little list', x: 0, y: -6, size: 1.2, layer: 'bottom' },
  ],
});

// What the writer wrote for that board with circuit-json-to-gerber 0.0.113 installed from npm, before it was vendored
// (the same files, on the same dependencies), less the time each file was made: a change here is a change to what a
// fab makes
const WRITTEN = '9705cd3ceb329cedb74b107e8edd7ffd259b7de10066da782566f132b969f1d3';
// (the time each file was made, which the writer puts in it in a few places, the only thing that changes from one run
// to the next)
const undated = (text) => text.replace(/\b\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z\b/g, '<made>');

test('the Gerbers and drill files for a board are byte for byte what the installed writer made', async () => {
  const files = await fabFiles(await render(board()), 'b'),
    fab = Object.keys(files)
      .filter((f) => !f.endsWith('.csv'))
      .sort();
  assert.ok(fab.some((f) => f.endsWith('.GTO')) && fab.some((f) => f.endsWith('-NPTH.DRL')), `made: ${fab}`);
  for (const f of fab) assert.notEqual(undated(files[f]), files[f], `${f}: its date is found and left out`);
  const all = sha256(fab.map((f) => `${f}\n${undated(files[f])}`).join('\n'));
  assert.equal(all, WRITTEN, 'the fab files are unchanged');
});
