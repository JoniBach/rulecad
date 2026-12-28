// The strict consumer npm run types compiles after making the declarations (scripts/types-consumer.mjs, issue #457).
// The whole emit is not run here: it writes a declaration beside every module, and CI's npm run types step runs it.
// This holds the generator to a tiny package of its own in a temporary folder: what it imports, the README blocks it
// takes, and that a declaration error fails the check while a sound one passes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  exportSpecifiers,
  consumerSource,
  readmeBlocks,
  consumerFiles,
  checkConsumer,
} from '../scripts/types-consumer.mjs';
import { spawnSync } from 'node:child_process';
import { TYPED, anyInDeclaration, checkAny, declarationModules, tscArgs } from '../scripts/types-guard.mjs';
import { shippedMatcher } from '../scripts/shipped.mjs';

const REPO = path.join(import.meta.dirname, '..');
// The tiny package needs neither Node's types nor the browser's, and reading them takes most of a compile's time
const QUICK = { types: [], lib: ['es2022'] };

test('every name a package is imported by: its own, and each subpath it exports', () => {
  assert.deepEqual(exportSpecifiers({ name: '@x/a', exports: './a.mjs' }), ['@x/a']);
  assert.deepEqual(exportSpecifiers({ name: '@x/a', exports: { types: './a.d.mts', default: './a.mjs' } }), ['@x/a']);
  assert.deepEqual(exportSpecifiers({ name: '@x/a', main: 'a.mjs' }), ['@x/a']);
  assert.deepEqual(
    exportSpecifiers({
      name: '@x/a',
      exports: {
        './threads': { types: './threads.d.mts', default: './threads.mjs' },
        '.': { types: './a.d.mts', default: './a.mjs' },
        './parts/*': './parts/*.mjs',
        './package.json': './package.json',
      },
    }),
    ['@x/a', '@x/a/threads'],
    'the package itself first; a pattern and a JSON file left out',
  );
});

test('the consumer imports everything each name gives', () => {
  const src = consumerSource(['@x/a', '@x/a/threads']);
  assert.match(src, /^import \* as m0 from '@x\/a';$/m);
  assert.match(src, /^import \* as m1 from '@x\/a\/threads';$/m);
  assert.match(src, /^export \{ m0, m1 \};$/m);
});

test("a README's TypeScript blocks, and only those", () => {
  const page = [
    '# a',
    '```js',
    'const js = 1;',
    '```',
    '```ts',
    'const a: number = 1;',
    '```',
    'words',
    '```typescript',
    'let b: string;',
    '```',
    '```text',
    'out',
    '```',
  ].join('\r\n');
  assert.deepEqual(readmeBlocks(page), ['const a: number = 1;\n', 'let b: string;\n']);
});

// A tiny workspace: packages/tiny with a declaration, a README with a TypeScript block, and node_modules/@x/tiny
// linked to it, as npm links a workspace's packages
function fixture(declaration, block) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-types-test-')),
    pkg = path.join(root, 'packages', 'tiny');
  fs.mkdirSync(pkg, { recursive: true });
  fs.writeFileSync(
    path.join(pkg, 'package.json'),
    JSON.stringify({ name: '@x/tiny', type: 'module', exports: { types: './tiny.d.mts', default: './tiny.mjs' } }),
  );
  fs.writeFileSync(path.join(pkg, 'tiny.mjs'), 'export const width = (o) => o.width;\n');
  fs.writeFileSync(path.join(pkg, 'tiny.d.mts'), declaration);
  fs.writeFileSync(path.join(pkg, 'README.md'), `# tiny\n\n\`\`\`ts\n${block}\n\`\`\`\n`);
  fs.mkdirSync(path.join(root, 'node_modules', '@x'), { recursive: true });
  fs.symlinkSync(pkg, path.join(root, 'node_modules', '@x', 'tiny'), 'junction');
  // the compiler, from the repository's install
  for (const dep of ['typescript'])
    fs.symlinkSync(path.join(REPO, 'node_modules', dep), path.join(root, 'node_modules', dep), 'junction');
  return root;
}
const remove = (root) => {
  for (const link of ['typescript', '@x/tiny']) fs.unlinkSync(path.join(root, 'node_modules', link));
  fs.rmSync(root, { recursive: true, force: true });
};

test('the files of a consumer: every export, and each README block as a module of its own', () => {
  const root = fixture('export function width(o: { width: number }): number;\n', 'const w: number = 1;');
  try {
    const files = consumerFiles(root, ['tiny']);
    assert.deepEqual(Object.keys(files), ['consumer.mts', 'readme-tiny-1.mts']);
    assert.match(files['consumer.mts'], /from '@x\/tiny'/);
    assert.match(files['readme-tiny-1.mts'], /^const w: number = 1;$/m);
    assert.match(files['readme-tiny-1.mts'], /^export \{\};$/m, 'a module, so two blocks may both name a const');
  } finally {
    remove(root);
  }
});

test('a declaration that does not compile fails the check; a sound one, with its README, passes', () => {
  const sound = fixture(
    'export function width(o: { width: number }): number;\n',
    "import { width } from '@x/tiny';\nconst w: number = width({ width: 6 });",
  );
  try {
    const r = checkConsumer(sound, ['tiny'], QUICK);
    assert.equal(r.ok, true, r.output);
  } finally {
    remove(sound);
  }
  // the fault frames' tables had: a declaration naming something that does not exist (TS2304), which only a check
  // of the declarations themselves (no --skipLibCheck) sees
  const broken = fixture('export function width(o: { width: Missing }): number;\n', 'const w: number = 1;');
  try {
    const r = checkConsumer(broken, ['tiny'], QUICK);
    assert.equal(r.ok, false);
    assert.match(r.output, /TS2304/);
    assert.match(r.output, /^packages\/tiny\/tiny\.d\.mts\(/m, 'named from the repository, where to put it right');
  } finally {
    remove(broken);
  }
  // and an option a function reads that its declaration leaves out, used in a README block (mesh's width, before)
  const drift = fixture(
    'export function width(o: { centre?: number }): number;\n',
    "import { width } from '@x/tiny';\nwidth({ centre: 30, width: 6 });",
  );
  try {
    const r = checkConsumer(drift, ['tiny'], QUICK);
    assert.equal(r.ok, false);
    assert.match(r.output, /readme-tiny-1\.mts.*TS2353/);
  } finally {
    remove(drift);
  }
});

// ---------- issue #463: the `any` guard, cad and pcb typed, and returns typed as what they hold ----------

test('the guard names each exported function whose whole parameter or return is `any`, and nothing deeper', () => {
  const source = [
    'export function discretise(p: any): any;',
    'export function closestAt(a: Face[], b: Face[], reach?: number): { gap: number; overlap?: true };',
    'export function pick(b: any, { part }?: { part?: string }): Record<string, any>;',
    'export const fmt: (n: any) => string;',
    'declare function inner(x: any): any;',
    'export function spread(...xs: any[]): any[];',
  ].join('\n');
  assert.deepEqual(anyInDeclaration(source, 'packages/x/x.d.mts'), [
    'packages/x/x.d.mts: discretise(p)',
    'packages/x/x.d.mts: discretise() returns',
    'packages/x/x.d.mts: pick(b)',
    'packages/x/x.d.mts: fmt(n)',
  ]);
});

test('a new `any` fails the guard, and so does one put right but still listed (the list only shrinks)', () => {
  const allowed = ['a.d.mts: f(x)', 'a.d.mts: g() returns'];
  assert.deepEqual(checkAny(['a.d.mts: f(x)', 'a.d.mts: g() returns'], allowed), { ok: true, added: [], gone: [] });
  assert.deepEqual(checkAny([...allowed, 'a.d.mts: h() returns'], allowed), {
    ok: false,
    added: ['a.d.mts: h() returns'],
    gone: [],
  });
  assert.deepEqual(checkAny(['a.d.mts: f(x)'], allowed), { ok: false, added: [], gone: ['a.d.mts: g() returns'] });
});

test('the list of allowed `any`s names real places, once each', () => {
  const list = JSON.parse(fs.readFileSync(path.join(REPO, 'scripts', 'types-any-allowed.json'), 'utf8'));
  assert.equal(new Set(list).size, list.length, 'no entry twice');
  for (const e of list) {
    assert.match(e, /^packages\/[\w-]+\/[\w/.-]+\.d\.mts: [\w$]+\((#\d+|[\w$]+)?\)( returns)?$/, e);
    const dir = e.split('/')[1];
    assert.ok(TYPED.includes(dir), `${e}: ${dir} is not a typed package`);
  }
  // the two the review found, typed now, are not on it
  assert.ok(!list.some((e) => /topopt\/\w+\.d\.mts: (discretise|model)\(/.test(e)));
});

test('cad and pcb are typed: every subpath of each is in the strict consumer, with types conditions shipped', () => {
  assert.ok(TYPED.includes('cad') && TYPED.includes('pcb'));
  assert.ok(TYPED.indexOf('pcb') < TYPED.indexOf('cad'), 'cad names pcb, so pcb is made first');
  const consumer = consumerFiles(REPO, ['cad', 'pcb'])['consumer.mts'];
  for (const s of [
    '@rulecad/cad/assembly',
    '@rulecad/cad/check',
    '@rulecad/cad/codes',
    '@rulecad/pcb',
    '@rulecad/pcb/codes',
  ])
    assert.match(consumer, new RegExp(`from '${s}';`), s);
  for (const dir of ['cad', 'pcb']) {
    const json = JSON.parse(fs.readFileSync(path.join(REPO, 'packages', dir, 'package.json'), 'utf8'));
    const ships = shippedMatcher(json);
    assert.equal(typeof json.exports, 'object');
    for (const [key, v] of Object.entries(json.exports)) {
      assert.equal(typeof v, 'object', `${dir} ${key}: { types, default }`);
      assert.equal(v.types, v.default.replace(/\.mjs$/, '.d.mts'), `${dir} ${key}`);
      assert.ok(ships(v.types.slice(2)), `${dir}: ${v.types} is in its files`);
    }
    assert.deepEqual(
      declarationModules(path.join(REPO, 'packages', dir)).filter((m) => m.includes('test')),
      [],
    );
  }
  assert.ok(
    shippedMatcher(JSON.parse(fs.readFileSync(path.join(REPO, 'packages/pcb/package.json'), 'utf8')))(
      'vendor/README.md',
    ),
  );
});

// The README examples the review found failing in a strict TypeScript project (closestAt().overlap, resolve(o).units,
// hole('M4').model), compiled against declarations made from the packages' JSDoc as it is now. The packages' modules
// are copied to a folder of their own and their declarations made there, so that declarations left beside the
// repository's modules by an earlier npm run types are never read in their place (the whole emit is CI's npm run types).
test("the README examples of fit, variables and fixings compile against their packages' own declarations", () => {
  const dirs = ['fit', 'variables', 'fixings'];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-types-readme-'));
  const links = [];
  const link = (target, at) => {
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.symlinkSync(target, at, 'junction');
    links.push(at);
  };
  try {
    // the installed packages, as npm links them, but these three from the copies
    const modules = path.join(REPO, 'node_modules');
    for (const name of fs.readdirSync(modules))
      if (name === '@rulecad') {
        for (const p of fs.readdirSync(path.join(modules, name)))
          if (!dirs.includes(p)) link(path.join(modules, name, p), path.join(root, 'node_modules', name, p));
      } else if (!name.startsWith('.')) link(path.join(modules, name), path.join(root, 'node_modules', name));
    for (const dir of dirs) {
      const from = path.join(REPO, 'packages', dir),
        to = path.join(root, 'packages', dir);
      fs.mkdirSync(to, { recursive: true });
      for (const f of fs.readdirSync(from))
        if (f.endsWith('.mjs') || f === 'package.json' || f === 'README.md')
          fs.copyFileSync(path.join(from, f), path.join(to, f));
      link(to, path.join(root, 'node_modules', '@rulecad', dir));
    }
    for (const dir of dirs) {
      const folder = path.join('packages', dir),
        made = declarationModules(path.join(root, folder)).map((m) => path.join(folder, m));
      const run = spawnSync(
        process.execPath,
        tscArgs(path.join('node_modules', 'typescript', 'bin', 'tsc'), made, folder, folder),
        { cwd: root, encoding: 'utf8' },
      );
      assert.equal(run.status, 0, `${dir}'s declarations: ${run.stdout}${run.stderr}`);
    }
    const files = consumerFiles(root, dirs);
    for (const [dir, says] of [
      ['fit', /\.overlap\b/],
      ['variables', /\bunits\b/],
      ['fixings', /\.model\.diameter\b/],
    ])
      assert.ok(
        Object.entries(files).some(([name, code]) => name.startsWith(`readme-${dir}-`) && says.test(code)),
        `${dir}'s README has its TypeScript example`,
      );
    const r = checkConsumer(root, dirs);
    assert.equal(r.ok, true, r.output);
  } finally {
    for (const at of links) fs.unlinkSync(at); // the links first, so removing the folder never reaches through them
    fs.rmSync(root, { recursive: true, force: true });
  }
});
