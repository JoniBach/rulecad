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
