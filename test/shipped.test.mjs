// scripts/shipped.mjs: which files npm packs into a package, read from its package.json alone, so that the change-note
// check (scripts/notes-check.mjs) can tell a shipped file from a test, even one a pull request deleted. Held here to
// `npm pack` itself, for every file git tracks in every package.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { shippedMatcher } from '../scripts/shipped.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('the shipped-file reader agrees with npm pack on every tracked file of every package', (t) => {
  if (!fs.existsSync(path.join(root, '.git'))) return t.skip('not a git checkout');
  const packed = JSON.parse(
    execFileSync('npm', ['pack', '--dry-run', '--json', '--workspaces', '--ignore-scripts'], {
      cwd: root,
      encoding: 'utf8',
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 << 20,
    }),
  );
  const byName = new Map(packed.map((p) => [p.name, new Set(p.files.map((f) => f.path.replace(/\\/g, '/')))]));
  const dirs = fs
    .readdirSync(path.join(root, 'packages'))
    .filter((d) => fs.existsSync(path.join(root, 'packages', d, 'package.json')));
  const wrong = [];
  for (const d of dirs) {
    const json = JSON.parse(fs.readFileSync(path.join(root, 'packages', d, 'package.json'), 'utf8'));
    const shipped = shippedMatcher(json),
      npm = byName.get(json.name);
    assert.ok(npm, `npm packed ${json.name}`);
    const tracked = execFileSync('git', ['ls-files', '-z', `packages/${d}`], { cwd: root, encoding: 'utf8' })
      .split('\0')
      .filter(Boolean)
      .map((f) => f.slice(`packages/${d}/`.length));
    for (const f of tracked)
      if (shipped(f) !== npm.has(f)) wrong.push(`packages/${d}/${f}: npm ${npm.has(f) ? 'packs' : 'leaves out'} it`);
  }
  assert.deepEqual(wrong, []);
});

test('the shipped-file reader: files patterns from the package folder, folders whole, ! anywhere, and what npm always takes or leaves', () => {
  const shipped = shippedMatcher({
    files: ['*.mjs', 'lib', 'rules/*.json', '!test.mjs'],
    main: 'main.js',
    bin: { x: './bin/x.mjs' },
  });
  const yes = [
    'a.mjs',
    'lib/deep/b.txt',
    'rules/r.json',
    'README.md',
    'LICENSE',
    'package.json',
    'main.js',
    'bin/x.mjs',
  ];
  const no = [
    'test/a.mjs',
    'test.mjs',
    'lib/test.mjs',
    'rules/sub/r.json',
    'changes/note.md',
    'changes/README.md',
    'lib/node_modules/x.mjs',
    'lib/.DS_Store',
    'other.txt',
  ];
  for (const f of yes) assert.equal(shipped(f), true, `${f} is shipped`);
  for (const f of no) assert.equal(shipped(f), false, `${f} is not shipped`);
  const all = shippedMatcher({});
  assert.equal(all('anything/here.txt'), true, 'with no files list, npm packs everything');
  assert.equal(all('node_modules/x/y.js'), false);
});
