// frames loads the rule sets a call needs, not all of them (issue #509). It imported all 243 of its rule sets as it
// loaded, so a page that drew one slot nut fetched about 300 files, or bundled 1.4 MB. Now each set is loaded by name
// (await load([...])), with what it names, and a call on a set not loaded yet is refused with rules.not-loaded. Here:
// the modules Node loads for `import { slotNut } from '@rulecad/frames'`, before and after loading one nut, counted;
// the refusal of a call made too soon; the names a load refuses, with nothing fetched; and the bundle a page gets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import nodeModule from 'node:module';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as frames from '@rulecad/frames';
import * as fixings from '@rulecad/fixings';

const NUT = 'slot-nut-6-misumi-m5-slide-in';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

// A child Node, run with a hook that notes every module it resolves, that imports { slotNut } and then loads one nut:
// the files it loaded at each step ({ files, rules }: every file but JSCAD's own, and the rule sets among them)
const SCRIPT = `
import nodeModule from 'node:module';
const seen = new Set();
nodeModule.registerHooks({ resolve(s, c, next) { const r = next(s, c); seen.add(r.url); return r; } });
const step = () => {
  const files = [...seen].filter((u) => u.startsWith('file:') && !/node_modules\\/@jscad\\//.test(u));
  return { files: files.length, rules: files.filter((u) => /\\/rules\\//.test(u)).map((u) => u.replace(/.*\\/rules\\//, '')).sort() };
};
const { slotNut, load } = await import('@rulecad/frames');
const imported = step();
const loaded = await load([${JSON.stringify(NUT)}]);
const drawn = !!slotNut(${JSON.stringify(NUT)});
console.log(JSON.stringify({ imported, after: step(), loaded, drawn }));
`;
const child = () =>
  new Promise((resolve, reject) =>
    execFile(
      process.execPath,
      ['--input-type=module', '-e', SCRIPT],
      { cwd: ROOT, encoding: 'utf8', timeout: 120_000 },
      (e, out, err) => (e ? reject(new Error(`${e.message}\n${err}`)) : resolve(JSON.parse(out))),
    ),
  );

test(
  'importing { slotNut } loads a few rule sets, not all 243, and loading one nut loads it, its slot and its thread',
  { skip: typeof nodeModule.registerHooks !== 'function' && 'needs module.registerHooks (Node 22.15 and later)' },
  async () => {
    const r = await child();
    // (the sets every call reads, imported up front: the vocabulary, the printer, the plastics and metals, the one
    // outline the kit draws, and fixings' engagement, pins, magnets, hex keys and lead screw)
    assert.ok(
      r.imported.rules.length <= 20,
      `${r.imported.rules.length} rule sets loaded on import: ${r.imported.rules}`,
    );
    assert.ok(!r.imported.rules.includes(`${NUT}.mjs`), 'the nut is not loaded before it is asked for');
    // a few tens of files in all (frames, fixings, fea, shapes and those sets): it was over 300
    assert.ok(r.imported.files < 100, `${r.imported.files} files loaded on import`);
    assert.deepEqual(r.loaded, ['m5', 'slot-6-misumi', NUT], 'the nut, the slot it names and its thread');
    assert.deepEqual(
      r.after.rules.filter((f) => !r.imported.rules.includes(f)),
      ['m5.mjs', 'slot-6-misumi.mjs', `${NUT}.mjs`],
      'only the sets loaded are fetched',
    );
    assert.equal(r.drawn, true, 'and the nut is drawn');
  },
);

test('a call on a set not loaded yet is refused with rules.not-loaded, naming the set and the load to make', async () => {
  const loadedNow = () => frames.ruleSets().filter((n) => frames.isLoaded(n));
  // (only the plastics frames imports anyway are loaded before anything is asked for)
  assert.deepEqual(loadedNow().sort(), ['petg', 'pla']);
  let e = null;
  try {
    frames.slotNut(NUT);
  } catch (x) {
    e = x;
  }
  assert.equal(e?.code, 'rules.not-loaded', e?.message);
  assert.equal(e.field, 'name');
  assert.equal(e.got, NUT);
  assert.ok(e.message.includes(`await frames.load(["${NUT}"])`), e.message);
  // loaded, the call is made as it always was; the sets loaded are counted
  assert.deepEqual(await frames.load([NUT]), ['m5', 'slot-6-misumi', NUT]);
  assert.ok(frames.slotNut(NUT));
  assert.deepEqual(loadedNow().sort(), ['m5', 'petg', 'pla', 'slot-6-misumi', NUT].sort());
  // fixings loads the thread the nut names, which it reads to draw the nut's hole
  assert.equal(fixings.isLoaded('m5'), true);
  assert.equal(fixings.isLoaded('m4'), false);
  // a call that looks through every slot nut needs them all, and says so by the part's name
  await frames.load(['profile-2020-misumi-hfs5']);
  e = null;
  try {
    frames.nutFor('profile-2020-misumi-hfs5', 'top', 'M5');
  } catch (x) {
    e = x;
  }
  assert.equal(e?.code, 'rules.not-loaded', e?.message);
  assert.ok(e.message.includes('await frames.load(["slot_nut"])'), e.message);
  // the lists need nothing loaded: they read the index
  assert.equal(frames.slotNuts().length, frames.ruleSets('slot_nut').length);
  assert.ok(frames.profiles().includes('profile-2040-misumi-hfs5'));
});

test('load refuses any name frames reads no set by, and fetches nothing for it', async () => {
  const before = frames.ruleSets().filter((n) => frames.isLoaded(n));
  const refused = [
    '../../x',
    '../rules/m3.mjs',
    '/etc/passwd',
    'file:///etc/passwd',
    'data:text/javascript,export default {name:"m3",rules:{}}',
    'https://example.com/m3.mjs',
    '__proto__',
    'constructor',
    'toString',
    'hasOwnProperty',
    'M3', // (a thread as written, not a set's name)
    'a4988', // (a set of @rulecad/rules that frames does not read: a stepper driver)
    'my-own-profile', // (a workspace's own set: handed to a call in { sets }, never loaded)
    '',
    ' m3',
  ];
  for (const name of refused) {
    const e = await frames.load([name]).then(
      () => null,
      (x) => x,
    );
    assert.equal(e?.code, 'rules.unknown', `${JSON.stringify(name)}: ${e?.message}`);
    assert.equal(e.field, 'names');
  }
  for (const names of [null, 42, {}, { length: 1, 0: 'm3' }, [null], [['m3']]]) {
    const e = await frames.load(names).then(
      () => null,
      (x) => x,
    );
    assert.equal(e?.code, 'rules.unknown', `${JSON.stringify(names)}: ${e?.message}`);
  }
  // one bad name refuses the whole call, before any of it is fetched
  const e = await frames.load(['m4', '../../x']).then(
    () => null,
    (x) => x,
  );
  assert.equal(e?.code, 'rules.unknown');
  assert.equal(frames.isLoaded('m4'), false, 'nothing of a refused call is loaded');
  assert.deepEqual(
    frames.ruleSets().filter((n) => frames.isLoaded(n)),
    before,
    'nothing was loaded',
  );
});

test('load refuses a value its message cannot write out (a BigInt, a list that holds itself) with rules.unknown too', async () => {
  const loop = [];
  loop.push(loop);
  for (const names of [1n, [1n], loop, ['m3', loop]]) {
    const e = await frames.load(/** @type {any} */ (names)).then(
      () => null,
      (x) => x,
    );
    assert.equal(e?.code, 'rules.unknown', `${typeof names}: ${e?.message}`);
    assert.equal(e.field, 'names');
  }
});

test('load reads each set once, however often a list names it, so a long list of one name does not hang a page', async () => {
  const t0 = Date.now();
  const got = await frames.load([...Array(200_000).fill('thread'), ...Array(200_000).fill('m4')]);
  assert.ok(got.includes('m4') && got.includes('m3'), 'every thread set is loaded');
  assert.equal(new Set(got).size, got.length, 'each name once');
  // (it took minutes when every copy of every name was read again; a few hundred milliseconds now)
  assert.ok(Date.now() - t0 < 20_000, `took ${Date.now() - t0} ms`);
});

// What a page's bundler makes of one import: the entry and the files it imports up front (each rule set's import() is
// a file of its own, fetched when the set is loaded), minified, with JSCAD and Manifold left for the page's import map
async function bundled(name, pkg) {
  const esbuild = await import('esbuild');
  const r = await esbuild.build({
    stdin: { contents: `import { ${name} } from '${pkg}'; console.log(${name});`, resolveDir: ROOT, loader: 'js' },
    bundle: true,
    minify: true,
    splitting: true,
    format: 'esm',
    platform: 'browser',
    write: false,
    metafile: true,
    outdir: '/bundle',
    external: ['@jscad/*', 'manifold-3d', 'node:*'],
    logLevel: 'silent',
  });
  const outs = r.metafile.outputs,
    entry = Object.keys(outs).find((k) => outs[k].entryPoint === '<stdin>'),
    up = new Set();
  const walk = (k) => {
    if (up.has(k)) return;
    up.add(k);
    for (const i of outs[k].imports) if (i.kind === 'import-statement' && outs[i.path]) walk(i.path);
  };
  walk(entry);
  return { bytes: [...up].reduce((a, k) => a + outs[k].bytes, 0), files: Object.keys(outs).length };
}

// The budget for one function's bundle: { slotNut } was 1,397 KB with every set in it, and is about 120 KB now
const BUDGET = 150 * 1024;

test('a page bundling { slotNut } from frames gets under 150 KB up front, each rule set a file of its own', async () => {
  const b = await bundled('slotNut', '@rulecad/frames');
  assert.ok(b.bytes < BUDGET, `{ slotNut } bundles to ${Math.round(b.bytes / 1024)} KB up front`);
  assert.ok(b.files > 200, `the sets are split out (${b.files} files)`);
  for (const [name, pkg] of [
    ['hole', '@rulecad/fixings'],
    ['motorModel', '@rulecad/motors'],
  ]) {
    const x = await bundled(name, pkg);
    assert.ok(x.bytes < BUDGET, `{ ${name} } from ${pkg} bundles to ${Math.round(x.bytes / 1024)} KB up front`);
  }
});
