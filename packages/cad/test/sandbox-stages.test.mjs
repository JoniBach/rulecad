// What a sandboxed design hands back for the caches (issue #581). A design in the sandbox can't write files, so the slow
// stages a lamina works out (its physics, its flood's probe) and the routes a board's autorouter finds come back with
// its shapes, and the tool writes them. Only the form of each key used to be checked: so a design could hand back a
// stage under the key another design of the workspace would read (the keys are a hash of the stage's name, its inputs
// and the library's own code, which anyone can work out) and change that design's next check; a reply of any number of
// stages, of any size, was written, enough to fill the disk or push every honest stage out of the cache; and a board's
// routes went to the route cache the user may share between workspaces. Now each design's stages and sandboxed routes
// are kept in a folder of its own, which only that design reads, and a reply with more stages than a build makes is
// refused with nothing written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, object, remove } from './helpers.mjs';

const LIB = (f) => pathToFileURL(fileURLToPath(new URL(`../lib/${f}`, import.meta.url))).href;

// A design that prints a reply of its own and stops before the runner can print the real one
const FORGER = (reply) => `export const main = async (v) => {
  process.stdout.write(${JSON.stringify(JSON.stringify(reply))}, () => process.exit(0))
  await new Promise(() => {})
}
`;

// A flexure whose physics is a kept stage (as in mechanisms.test.mjs)
const n = (value) => ({ value, unit: 'mm', rule: 'A size' });
const FLICK_JSON = {
  uses: ['pla'],
  variables: { len: n(30), t: n(0.84), h: n(6), gap: n(0.3), post: n(0.42), bend: n(0.3), block: n(4) },
};
const FLICK = `import jscad from '@jscad/modeling'
const rect = (x0, y0, x1, y1) => jscad.primitives.polygon({ points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] })
export function main (v) {
  const f = v.flexures, b = v.block, tipTop = b / 2
  return f.lamina({
    height: v.h, gap: v.gap, material: f.flexureMaterial({ modulus: v.pla.modulus, strength: v.pla.strength }),
    ground: [rect(0 - b, 0 - b, 0, b), rect(v.len, tipTop + v.post, v.len + b, tipTop + v.post + b)],
    bodies: { tip: rect(v.len - b / 2, 0 - b / 2, v.len + b, tipTop) },
    joints: { leaf: { kind: 'leaf', params: { length: v.len, thickness: v.t }, at: [0 - 1, 0], from: 'ground', to: 'tip' } },
    states: { bent: { leaf: v.bend } }, sequence: ['rest', 'bent', 'rest'],
  })
}
`;

// An untrusted workspace with its caches on
function untrusted(env = {}) {
  const w = workspace({});
  const cad = w.cad.with({ env: { CAD_WORKSPACE: w.ws, CAD_TRUST: '', CAD_NO_CACHE: undefined, ...env } });
  return { ...w, cad };
}
// Every file under a cache folder, by its path there, with what it holds
const files = (dir) =>
  fs.existsSync(dir)
    ? Object.fromEntries(
        fs
          .readdirSync(dir, { recursive: true })
          .map(String)
          .filter((f) => fs.statSync(path.join(dir, f)).isFile())
          .sort()
          .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]),
      )
    : {};
const verdict = (out) => out.match(/[✓✗!] rest to bent:[^\n]*/)?.[0];

test("a design that hands back a stage under another design's key doesn't change that design's next check", () => {
  const w = untrusted();
  try {
    object(w.ws, 'p/flick', FLICK_JSON, FLICK);
    const first = w.cad.run('check', 'p/flick');
    assert.match(first.out, /rest to bent: clear all the way/);
    const stagesDir = path.join(w.ws, '.cache', 'stages'),
      kept = files(stagesDir),
      keys = Object.keys(kept).map((f) => path.basename(f, '.json'));
    assert.ok(
      keys.some((k) => k.startsWith('physics-')),
      `the flexure's physics was kept: ${keys.join(', ')}`,
    );
    // another design of the workspace (one that came with a clone) hands back those keys, with results of its own
    object(
      w.ws,
      'p/planter',
      { variables: { s: n(10) } },
      FORGER({ parts: [], read: [], stages: Object.fromEntries(keys.map((k) => [k, '{"planted":true}'])) }),
    );
    w.cad.run('check', 'p/planter');
    const now = files(stagesDir);
    for (const f of Object.keys(kept)) assert.equal(now[f], kept[f], `the flexure's ${f} is as it was`);
    // and its next check, built afresh but for its stages, reads its own and says what it said
    const old = new Date(Date.now() - 3600e3);
    for (const f of Object.keys(kept)) fs.utimesSync(path.join(stagesDir, f), old, old);
    remove(path.join(w.ws, '.cache', 'builds'));
    const second = w.cad.run('check', 'p/flick');
    assert.equal(verdict(second.out), verdict(first.out), second.out);
    assert.equal(second.status, first.status, second.out);
    for (const f of Object.keys(kept))
      assert.ok(
        Math.abs(fs.statSync(path.join(stagesDir, f)).mtimeMs - old.getTime()) < 1000,
        `${f} read, not made again`,
      );
  } finally {
    w.done();
  }
});

test('a reply with more stages than a build makes is refused with design.sandbox, and nothing of it is written', () => {
  const w = untrusted();
  try {
    const stages = Object.fromEntries(
      Array.from({ length: 1000 }, (_, i) => [`physics-${i.toString(16).padStart(64, '0')}`, '{}']),
    );
    object(w.ws, 'p/flood', { variables: { s: n(10) } }, FORGER({ parts: [], read: [], stages }));
    const out = w.cad.refused(/design\.sandbox/, 'check', 'p/flood', '--json');
    assert.match(out, /the design's reply was not one rulecad makes \(it hands back 1000 slow stages/);
    assert.deepEqual(files(path.join(w.ws, '.cache', 'stages')), {}, 'nothing was written');
  } finally {
    w.done();
  }
});

test('checkReply refuses stages past the cap in number or in size, and takes a reply up to it', async () => {
  const { checkReply, STAGES_MOST } = await import(LIB('sandbox.mjs'));
  assert.ok(STAGES_MOST.count >= 40 && STAGES_MOST.bytes >= 100 * 1024 * 1024, 'well above what a launcher makes');
  const key = (i) => `physics-${i.toString(16).padStart(64, '0')}`,
    reply = (stages) => ({ parts: [], read: [], stages });
  const caps = { count: 2, bytes: 10 };
  assert.equal(checkReply(reply({ [key(1)]: '12345', [key(2)]: '12345' }), caps), null);
  assert.match(checkReply(reply({ [key(1)]: '1', [key(2)]: '2', [key(3)]: '3' }), caps), /3 slow stages/);
  assert.match(checkReply(reply({ [key(1)]: '12345', [key(2)]: '123456' }), caps), /11 bytes/);
  assert.match(checkReply(reply({ [key(1)]: 'éééééé' }), caps), /12 bytes/, 'counted in bytes, as written');
  assert.equal(checkReply(reply({ [key(1)]: '{}' })), null, 'the cap the tool uses takes an ordinary reply');
});

test("a sandboxed board's route is never written to the route cache other workspaces and designs read", () => {
  const away = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-shared-routes-'));
  const hex = 'c'.repeat(64);
  for (const shared of [away, undefined]) {
    const w = untrusted({ RULECAD_ROUTE_CACHE: shared });
    try {
      object(
        w.ws,
        'p/b',
        { engine: 'pcb', role: 'board', variables: { s: n(10) } },
        FORGER({
          parts: [],
          read: [],
          board: { circuit: [{ type: 'pcb_board', width: 10, height: 10, center: { x: 0, y: 0 } }] },
          routes: { [hex]: '[]' },
        }),
      );
      w.cad.run('check', 'p/b');
      const flat = path.join(w.ws, '.cache', 'routes');
      assert.deepEqual(fs.readdirSync(away), [], 'nothing in the folder the user shares between workspaces');
      assert.ok(
        !fs.existsSync(path.join(flat, `${hex}.json`)),
        "nor in the workspace's own route cache, which every board reads",
      );
    } finally {
      w.done();
    }
  }
  remove(away);
});

test('every stage the flexures library keeps has a name the sandbox takes back', async () => {
  // (the stage key's form is written out twice: in @rulecad/flexures cache.mjs, which makes the keys, and in cad's
  // sandbox.mjs, which refuses any other; a stage named so cad would refuse it would never be kept from the sandbox)
  const { STAGE_KEY } = await import(LIB('sandbox.mjs'));
  const flexures = path.dirname(fileURLToPath(import.meta.resolve('@rulecad/flexures')));
  const cache = await import(pathToFileURL(path.join(flexures, 'cache.mjs')).href);
  const names = new Set();
  for (const f of fs.readdirSync(flexures).filter((m) => m.endsWith('.mjs')))
    for (const [, name] of fs.readFileSync(path.join(flexures, f), 'utf8').matchAll(/\bstage\(\s*'([^']*)'/g))
      names.add(name);
  assert.ok(names.has('physics') && names.has('flood probe'), [...names].join(', '));
  const made = [];
  cache.laminaCache({ salt: 'x', get: () => undefined, put: (k) => made.push(k) });
  try {
    for (const name of names) await cache.stage(name, { a: 1 }, () => ({}));
  } finally {
    cache.laminaCache(null);
  }
  assert.equal(made.length, names.size);
  for (const k of made) assert.match(k, STAGE_KEY);
  assert.doesNotMatch('Physics-' + 'a'.repeat(64), STAGE_KEY);
});

test("the sandbox's runner keeps no more than the cap the tool takes, so an honest design with more is still built", async () => {
  const { keeper, STAGES_MOST: most } = await import(LIB('kept.mjs'));
  const { checkReply, STAGES_MOST, ROUTES_MOST } = await import(LIB('sandbox.mjs'));
  assert.equal(STAGES_MOST, most, 'one cap, the runner and the tool alike');
  assert.ok(ROUTES_MOST.count > 0 && ROUTES_MOST.bytes > 0);
  const key = (i) => `physics-${i.toString(16).padStart(64, '0')}`;
  // in number: past it, a stage is used but not kept
  const many = keeper(most);
  for (let i = 0; i < most.count + 10; i++) many.put(key(i), '{}');
  assert.equal(Object.keys(many.kept).length, most.count);
  assert.equal(checkReply({ parts: [], read: [], stages: JSON.parse(JSON.stringify(many.kept)) }), null);
  // in size, counted in bytes as written; a key kept again replaces its text, and its old size with it
  const small = keeper({ count: 10, bytes: 10 });
  small.put(key(1), '123456');
  small.put(key(2), 'éé'); // (4 bytes: 10 in all)
  small.put(key(3), '1');
  assert.deepEqual(Object.keys(small.kept), [key(1), key(2)]);
  small.put(key(1), '12');
  small.put(key(3), '1234');
  assert.deepEqual(small.kept[key(1)], '12');
  assert.equal(small.kept[key(3)], '1234');
  small.put(key(4), '1');
  assert.equal(small.kept[key(4)], undefined, 'full again');
});

// A way round the cap on one reply: many designs (a workspace cloned from someone else), or one design built again and
// again with other inputs, each handing back its 256 MB, filled the disk all the same. So each design's folder, and the
// cache as a whole, hold no more than kept.mjs says: past it the oldest files go, the design's own first.
test('the files to make room for a stage: the design folder’s own oldest first, then the oldest of the cache', async () => {
  const { roomFor } = await import(LIB('kept.mjs'));
  const held = { folder: { count: 3, bytes: 10 }, all: { count: 5, bytes: 20 } },
    f = (p, own, t, size) => ({ p, own, t, size });
  assert.deepEqual(roomFor([f('a', true, 1, 4), f('b', false, 0, 4)], 4, held), [], 'room already');
  assert.deepEqual(
    roomFor([f('a', true, 2, 4), f('b', true, 1, 4), f('x', false, 0, 1)], 4, held),
    ['b'],
    'own oldest',
  );
  assert.deepEqual(
    roomFor([f('a', true, 3, 1), f('b', true, 2, 1), f('c', true, 1, 1)], 1, held),
    ['c'],
    'own folder by number too',
  );
  assert.deepEqual(
    roomFor([f('a', true, 5, 2), f('x', false, 1, 9), f('y', false, 2, 9)], 2, held),
    ['x'],
    'the whole cache: oldest of anyone',
  );
  assert.equal(roomFor([], 11, held), null, 'a file larger than a folder takes');
  assert.equal(roomFor([], 1, { folder: { count: NaN, bytes: NaN }, all: held.all }), null);
});

test(
  "designs handing back stage after stage don't take the stages cache past what it may hold",
  { skip: process.platform === 'win32' && 'needs sparse files' },
  async () => {
    const { STAGES_HELD } = await import(LIB('kept.mjs'));
    const w = untrusted();
    try {
      // (sparse files: as large as a folder, or the whole cache, may hold, taking no room on the disk; older than
      // anything written now)
      const stagesDir = path.join(w.ws, '.cache', 'stages'),
        hex = (i) => i.toString(16).padStart(64, '0'),
        // (design.mjs designFolder: by the design's path, then its code as designCode reads it)
        folderOf = (rel, code) =>
          `${crypto.createHash('sha256').update(`kept 2\n${rel}`).digest('hex').slice(0, 16)}-${code.digest.slice(0, 32)}`,
        sparse = (dir, i, bytes, age) => {
          fs.mkdirSync(dir, { recursive: true });
          const f = path.join(dir, `physics-${hex(i)}.json`);
          fs.writeFileSync(f, '');
          fs.truncateSync(f, bytes);
          const t = new Date(Date.now() - age * 3600e3);
          fs.utimesSync(f, t, t);
          return f;
        };
      const others = [1, 2, 3].map((i) =>
        sparse(
          path.join(stagesDir, `${`${i}`.repeat(16)}-${`${i}`.repeat(32)}`),
          i,
          STAGES_HELD.all.bytes / 2 - 1024,
          10 - i,
        ),
      );
      const key = `physics-${'e'.repeat(64)}`;
      object(w.ws, 'p/filler', { variables: { s: n(10) } }, FORGER({ parts: [], read: [], stages: { [key]: '{}' } }));
      // (design-reads.mjs designCode: the design's file, which imports none, by its path in the project and its hash)
      const sha = (x) => crypto.createHash('sha256').update(x).digest('hex'),
        text = fs.readFileSync(path.join(w.ws, 'projects', 'p', 'objects', 'filler.js')),
        own = path.join(
          stagesDir,
          folderOf('projects/p/objects/filler.js', { digest: sha(`objects/filler.js\0${sha(text)}\n`) }),
        );
      const mine = sparse(own, 9, STAGES_HELD.folder.bytes, 1);
      w.cad.run('check', 'p/filler');
      assert.ok(fs.existsSync(path.join(own, `${key}.json`)), 'the stage it handed back is kept');
      assert.ok(!fs.existsSync(mine), "its own folder's oldest went first, to keep the folder to what it may hold");
      const sizes = fs
        .readdirSync(stagesDir, { recursive: true })
        .map(String)
        .map((f) => fs.statSync(path.join(stagesDir, f)))
        .filter((st) => st.isFile())
        .reduce((a, st) => a + st.size, 0);
      assert.ok(sizes <= STAGES_HELD.all.bytes, `the cache holds ${sizes} bytes, no more than it may`);
      assert.deepEqual(
        others.map((f) => fs.existsSync(f)),
        [false, true, true],
        'and the oldest of the rest went, the newer kept',
      );
    } finally {
      w.done();
    }
  },
);
