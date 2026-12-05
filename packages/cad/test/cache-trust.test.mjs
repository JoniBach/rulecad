// A .cache folder that came with a workspace is not taken for cad's own results (issue #708). cad keeps slow results in
// the workspace's .cache/ (built parts, print-check findings, a lamina's stages, routes) under a hash of what they were
// made from, which anyone with the same version of cad can work out: so a workspace that arrives as an archive, a copy
// or a repository with .cache/ committed could carry findings that say a part prints clean, or a stage that passes a
// mechanism that fails. Now each kept file starts with a line that vouches for it, made with a key of this user's own
// kept outside every workspace (lib/cache-file.mjs), and a file without one made with that key, for that very name and
// that very text, is a miss: worked out again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { workspace, object, BOX, remove, CAD } from './helpers.mjs';

const n = (value) => ({ value, unit: 'mm', rule: 'A size' });
const block = (size) => ({ uses: ['x1c'], variables: { w: n(size), d: n(size), h: n(size) } });
// A scratch folder for the keys of two users: never the real one in ~/.config/rulecad
const scratch = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-keys-')));
// Every file under a folder, by its path there
const filesIn = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { recursive: true })
        .map(String)
        .filter((f) => fs.statSync(path.join(dir, f)).isFile())
        .sort()
    : [];
// What a kept file holds past the line that vouches for it (all of it, for a file with no such line)
const bodyOf = (text) => (text.startsWith('rulecad-kept ') ? text.slice(text.indexOf('\n') + 1) : text);
// A kept file as another user's cad would write it, with their key (the format in lib/cache-file.mjs sealKept)
function sealWith(keyFile, name, text) {
  const key = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex'),
    sha = crypto.createHash('sha256').update(text).digest('hex'),
    mac = crypto.createHmac('sha256', key).update(`rulecad-kept 1\n${name}\n${sha}`).digest('hex');
  return `rulecad-kept 1 ${sha} ${mac}\n${text}`;
}
// The print check's kept findings of a workspace, each changed to say the part prints clean
const ALL_CLEAR = { findings: [{ level: 'pass', text: 'FORGED: no overhangs at all', code: 'print.bed' }] };

test("print findings planted in a workspace's .cache/ are not reported: the part is checked again", () => {
  const keys = scratch();
  const w = workspace();
  try {
    const cad = w.cad.with({ env: { CAD_CACHE_KEY: path.join(keys, 'mine'), CAD_NO_CACHE: undefined } });
    // a part too big for the bed: the check fails it
    object(w.ws, 'home/big', block(300), BOX);
    const first = cad.run('check', 'home/big');
    assert.notEqual(first.status, 0, first.out);
    assert.match(first.out, /✗[^\n]*bed/);
    // its kept findings replaced with ones that pass it, written plainly (as an older cad kept them, or by hand)
    const print = path.join(w.ws, '.cache', 'print');
    const kept = filesIn(print);
    assert.ok(kept.length, 'the findings were kept');
    for (const f of kept) fs.writeFileSync(path.join(print, f), JSON.stringify(ALL_CLEAR));
    const second = cad.run('check', 'home/big');
    assert.doesNotMatch(second.out, /FORGED/);
    assert.match(second.out, /✗[^\n]*bed/);
    assert.notEqual(second.status, 0, second.out);
    // and the findings it worked out again are kept in their place, as this user's own
    for (const f of filesIn(print)) assert.match(fs.readFileSync(path.join(print, f), 'utf8'), /^rulecad-kept 1 /);
  } finally {
    w.done();
    remove(keys);
  }
});

test('a .cache/ made by another user is a miss, though every file of it vouches for itself with their key', () => {
  const keys = scratch();
  const theirs = workspace(),
    mine = workspace();
  try {
    const as = (w, who) => w.cad.with({ env: { CAD_CACHE_KEY: path.join(keys, who), CAD_NO_CACHE: undefined } });
    object(theirs.ws, 'home/big', block(300), BOX);
    object(mine.ws, 'home/big', block(300), BOX);
    as(theirs, 'theirs').run('check', 'home/big');
    // they plant findings that pass the part, under their own key: their cad takes them
    const print = path.join(theirs.ws, '.cache', 'print');
    for (const f of filesIn(print))
      fs.writeFileSync(
        path.join(print, f),
        sealWith(path.join(keys, 'theirs'), `.cache/print/${f}`, JSON.stringify(ALL_CLEAR)),
      );
    const fooled = as(theirs, 'theirs').run('check', 'home/big');
    assert.match(fooled.out, /FORGED/, 'the planted file is well made: its own key takes it');
    // the workspace reaches this user with its .cache/ (an archive, a copy, a repository with .cache/ committed)
    fs.cpSync(path.join(theirs.ws, '.cache'), path.join(mine.ws, '.cache'), { recursive: true });
    const r = as(mine, 'mine').run('check', 'home/big');
    assert.doesNotMatch(r.out, /FORGED/);
    assert.match(r.out, /✗[^\n]*bed/);
    assert.notEqual(r.status, 0, r.out);
  } finally {
    theirs.done();
    mine.done();
    remove(keys);
  }
});

test("one design's kept build moved to another's name is a miss: a file is vouched for under its own name", () => {
  const keys = scratch();
  const w = workspace();
  try {
    const cad = w.cad.with({ env: { CAD_CACHE_KEY: path.join(keys, 'mine'), CAD_NO_CACHE: undefined } });
    object(w.ws, 'home/small', block(10), BOX);
    cad.run('check', 'home/small');
    const builds = path.join(w.ws, '.cache', 'builds'),
      small = filesIn(builds);
    object(w.ws, 'home/big', block(300), BOX);
    cad.run('check', 'home/big');
    const big = filesIn(builds).filter((f) => !small.includes(f));
    assert.equal(small.length, 1);
    assert.equal(big.length, 1);
    // the small cube's build (this user's own, well made) put where the big one's is kept, its findings gone
    fs.copyFileSync(path.join(builds, small[0]), path.join(builds, big[0]));
    remove(path.join(w.ws, '.cache', 'print'));
    const r = cad.run('check', 'home/big');
    assert.match(r.out, /300 × 300 × 300 mm/);
    assert.doesNotMatch(r.out, /10 × 10 × 10 mm/);
  } finally {
    w.done();
    remove(keys);
  }
});

test("this user's own cache is still read: a second check takes the kept build and findings", () => {
  const keys = scratch();
  const w = workspace();
  try {
    const cad = w.cad.with({ env: { CAD_CACHE_KEY: path.join(keys, 'mine'), CAD_NO_CACHE: undefined } });
    object(w.ws, 'home/block', block(20), BOX);
    cad.run('check', 'home/block');
    const cache = path.join(w.ws, '.cache'),
      before = Object.fromEntries(filesIn(cache).map((f) => [f, fs.readFileSync(path.join(cache, f), 'utf8')]));
    const old = new Date(Date.now() - 3600e3);
    for (const f of Object.keys(before)) fs.utimesSync(path.join(cache, f), old, old);
    cad.run('check', 'home/block');
    for (const [f, text] of Object.entries(before)) {
      assert.equal(fs.readFileSync(path.join(cache, f), 'utf8'), text, `${f} read, not made again`);
      assert.ok(fs.statSync(path.join(cache, f)).mtimeMs > old.getTime() + 1000, `${f} marked as used`);
    }
    // the key was made once, outside the workspace, for this user alone
    const key = fs.readFileSync(path.join(keys, 'mine'), 'utf8');
    assert.match(key, /^[0-9a-f]{64}\n$/);
    if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(keys, 'mine')).mode & 0o077, 0);
  } finally {
    w.done();
    remove(keys);
  }
});

// A flexure whose physics is a kept stage (as in sandbox-stages.test.mjs)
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
const verdict = (out) => out.match(/[✓✗!] rest to bent:[^\n]*/)?.[0];

for (const trust of ['', '1'])
  test(`a lamina's stages planted in .cache/stages are worked out again (${trust ? 'a trusted design, in the tool' : 'in the sandbox'})`, () => {
    const keys = scratch();
    const w = workspace({});
    try {
      const cad = w.cad.with({
        env: { CAD_CACHE_KEY: path.join(keys, 'mine'), CAD_WORKSPACE: w.ws, CAD_TRUST: trust, CAD_NO_CACHE: undefined },
      });
      object(w.ws, 'p/flick', FLICK_JSON, FLICK);
      const first = cad.run('check', 'p/flick');
      assert.match(first.out, /rest to bent: clear all the way/);
      const stages = path.join(w.ws, '.cache', 'stages'),
        kept = filesIn(stages);
      assert.ok(
        kept.some((f) => path.basename(f).startsWith('physics-')),
        `the physics was kept: ${kept.join(', ')}`,
      );
      // every stage replaced: half with plain text a design would choke on, half with the stage's own text sealed by
      // another user's key; and the builds gone, so the next check runs the design again
      fs.writeFileSync(path.join(keys, 'theirs'), `${'ab'.repeat(32)}\n`);
      kept.forEach((f, i) => {
        const at = path.join(stages, f),
          text = bodyOf(fs.readFileSync(at, 'utf8')),
          name = `.cache/stages/${f.split(path.sep).join('/')}`;
        fs.writeFileSync(at, i % 2 ? '{"planted":true}' : sealWith(path.join(keys, 'theirs'), name, text));
      });
      remove(path.join(w.ws, '.cache', 'builds'));
      const second = cad.run('check', 'p/flick');
      assert.equal(verdict(second.out), verdict(first.out), second.out);
      assert.equal(second.status, first.status, second.out);
      for (const f of filesIn(stages))
        assert.match(fs.readFileSync(path.join(stages, f), 'utf8'), /^rulecad-kept 1 /, `${f} made again`);
    } finally {
      w.done();
      remove(keys);
    }
  });

test('a cache key where a sandboxed design could read it is refused: no design is run beside it', () => {
  const w = workspace({});
  try {
    object(w.ws, 'home/block', block(20), BOX);
    const inProject = path.join(w.ws, 'projects', 'home', 'cache-key');
    const r = w.cad
      .with({ env: { CAD_CACHE_KEY: inProject, CAD_WORKSPACE: w.ws, CAD_TRUST: '', CAD_NO_CACHE: undefined } })
      .run('check', 'home/block');
    assert.notEqual(r.status, 0, r.out);
    assert.match(r.out, /cache key[^\n]*which a design may read, so the design isn't run/);
    assert.ok(!fs.existsSync(inProject), 'no key made in the workspace');
  } finally {
    w.done();
  }
});

// (a disc that does not tell capitals from small letters: macOS's and Windows' own; Linux's tell them apart)
const caseBlind = (dir) => fs.existsSync(path.join(path.dirname(dir), path.basename(dir).toUpperCase()));
test('a cache key in the workspace spelled with other capitals is still found there', (t) => {
  const w = workspace({});
  try {
    if (!caseBlind(w.ws)) return t.skip('this disc tells capitals from small letters');
    object(w.ws, 'home/block', block(20), BOX);
    const upper = path.join(path.dirname(w.ws), path.basename(w.ws).toUpperCase()),
      inProject = path.join(w.ws, 'projects', 'home', 'cache-key');
    const env = { CAD_CACHE_KEY: path.join(upper, 'projects', 'home', 'cache-key'), CAD_WORKSPACE: w.ws };
    // in the sandbox's reach: refused, the design not run
    const r = w.cad.with({ env: { ...env, CAD_TRUST: '', CAD_NO_CACHE: undefined } }).run('check', 'home/block');
    assert.notEqual(r.status, 0, r.out);
    assert.match(r.out, /cache key[^\n]*which a design may read, so the design isn't run/);
    assert.ok(!fs.existsSync(inProject), 'no key made in the workspace');
    // and in the tool's own process: a key of the run's own, none kept in the workspace
    const trusted = w.cad.with({ env: { ...env, CAD_TRUST: '1', CAD_NO_CACHE: undefined } }).run('check', 'home/block');
    assert.match(trusted.out, /could not use its cache key[^\n]*inside the workspace/);
    assert.ok(!fs.existsSync(inProject), 'no key made in the workspace');
  } finally {
    w.done();
  }
});

test('readCacheText takes only a file this user kept, under its own name, as it was kept', async () => {
  const keys = scratch();
  const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-cachetrust-')));
  const away = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-shared-')));
  const was = process.cwd(),
    wasKey = process.env.CAD_CACHE_KEY;
  try {
    process.chdir(ws);
    process.env.CAD_CACHE_KEY = path.join(keys, 'mine');
    const lib = await import(new URL('./lib/cache-file.mjs', CAD).href);
    const { keptText } = await import(new URL('./lib/kept.mjs', CAD).href);
    const cache = (...p) => path.join(ws, '.cache', ...p);
    assert.equal(lib.writeCacheFile(cache('a', 'one.json'), '{"x":1}'), true);
    assert.deepEqual(lib.readCacheJson(cache('a', 'one.json')), { x: 1 });
    assert.equal(lib.readCacheText(cache('a', 'one.json')), '{"x":1}');
    // moved to another name: a miss, and removed
    fs.copyFileSync(cache('a', 'one.json'), cache('a', 'two.json'));
    assert.equal(lib.readCacheJson(cache('a', 'two.json')), undefined);
    assert.equal(fs.existsSync(cache('a', 'two.json')), false);
    // its text changed, its line left: a miss
    fs.writeFileSync(cache('a', 'one.json'), fs.readFileSync(cache('a', 'one.json'), 'utf8').replace('1}', '2}'));
    assert.equal(lib.readCacheJson(cache('a', 'one.json')), undefined);
    // a file of an older cad, with no line: a miss
    fs.writeFileSync(cache('a', 'old.json'), '{"x":1}');
    assert.equal(lib.readCacheJson(cache('a', 'old.json')), undefined);
    // another user's key: a miss
    fs.writeFileSync(path.join(keys, 'theirs'), `${'ab'.repeat(32)}\n`);
    fs.writeFileSync(cache('a', 'theirs.json'), sealWith(path.join(keys, 'theirs'), '.cache/a/theirs.json', '{"x":1}'));
    assert.equal(lib.readCacheJson(cache('a', 'theirs.json')), undefined);
    // a file for people to read is written as it is
    assert.equal(lib.writeCacheFile(cache('links', 'l.txt'), 'view  x\n', { signed: false }), true);
    assert.equal(fs.readFileSync(cache('links', 'l.txt'), 'utf8'), 'view  x\n');

    // what the sandbox is handed: the hash of each file the tool vouches for, and it reads only those, as they were
    const stages = cache('stages', 'd');
    lib.writeCacheFile(path.join(stages, 'physics-1.json'), '{"p":1}');
    fs.writeFileSync(path.join(stages, 'physics-2.json'), '{"p":2}');
    fs.writeFileSync(
      path.join(stages, 'physics-3.json'),
      sealWith(path.join(keys, 'theirs'), '.cache/stages/d/physics-3.json', '{"p":3}'),
    );
    const heads = lib.keptHeads(stages);
    assert.deepEqual(Object.keys(heads), ['physics-1']);
    assert.equal(keptText(stages, 'physics-1', heads), '{"p":1}');
    assert.equal(keptText(stages, 'physics-2', heads), undefined);
    assert.equal(keptText(stages, 'physics-3', heads), undefined);
    fs.writeFileSync(
      path.join(stages, 'physics-1.json'),
      fs.readFileSync(path.join(stages, 'physics-1.json'), 'utf8').replace('1}', '9}'),
    );
    assert.equal(keptText(stages, 'physics-1', heads), undefined, 'changed after the tool looked: a miss');

    // a route cache shared between workspaces, outside this one: vouched for under the route's own name
    const name = `.cache/routes/${'c'.repeat(64)}.json`,
      shared = path.join(away, `${'c'.repeat(64)}.json`);
    assert.equal(lib.writeCacheFile(shared, '[]', { name, root: away }), true);
    assert.equal(lib.readCacheText(shared, { name, root: away }), '[]');
    assert.deepEqual(Object.keys(lib.keptHeads(away, () => name)), ['c'.repeat(64)]);
    fs.writeFileSync(shared, '[1]');
    assert.equal(lib.readCacheText(shared, { name, root: away }), undefined);
    assert.ok(fs.existsSync(shared), 'a file of a folder outside the workspace is left');
    // the key: one file, read by every run
    assert.match(fs.readFileSync(path.join(keys, 'mine'), 'utf8'), /^[0-9a-f]{64}\n$/);
    // and never one inside the workspace, where a design could read it: this run's own is used instead
    process.env.CAD_CACHE_KEY = path.join(ws, 'cache-key');
    assert.equal(lib.writeCacheFile(cache('a', 'three.json'), '{"x":3}'), true);
    assert.equal(fs.existsSync(path.join(ws, 'cache-key')), false);
    assert.deepEqual(lib.readCacheJson(cache('a', 'three.json')), { x: 3 }, 'kept for the rest of this run');
    process.env.CAD_CACHE_KEY = path.join(keys, 'mine');
    assert.equal(lib.readCacheJson(cache('a', 'three.json')), undefined, 'and for no other');
  } finally {
    process.chdir(was);
    if (wasKey === undefined) delete process.env.CAD_CACHE_KEY;
    else process.env.CAD_CACHE_KEY = wasKey;
    remove(ws);
    remove(away);
    remove(keys);
  }
});
