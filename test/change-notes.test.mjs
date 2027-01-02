// Change notes stay where the release script reads them. A release deletes every note; if that emptied a package's
// changes folder, git forgot the folder, and a pull request rebased across the release had its new note moved beside
// the package's files, where no release reads it (this lost a note from #575). Each changes folder therefore keeps a
// README.md, and a note found anywhere else in a package fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { strayNotes } from '../scripts/release.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const packages = fs
  .readdirSync(path.join(root, 'packages'))
  .filter((d) => fs.existsSync(path.join(root, 'packages', d, 'package.json')))
  .sort();

test('no change note sits outside its package changes folder', () => {
  const stray = strayNotes(root);
  assert.deepEqual(
    stray.map((s) => `${s.file} is a change note: move it to ${s.belongs}, where the release reads it`),
    [],
  );
});

test('a change note beside a package files is found, named, and given the folder it belongs in', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-notes-'));
  try {
    const dir = path.join(tmp, 'packages', 'model-link');
    fs.mkdirSync(path.join(dir, 'changes'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'node_modules', 'x'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"@rulecad/model-link","version":"0.1.0"}\n');
    fs.writeFileSync(path.join(dir, 'README.md'), '# model-link\n');
    fs.writeFileSync(path.join(dir, 'changes', 'README.md'), 'Change notes.\n');
    fs.writeFileSync(path.join(dir, 'changes', 'fine.md'), '---\ntitle: fine\n---\n- fine\n');
    // a page with front matter that is not a note's, and a dependency's file, are left alone
    fs.writeFileSync(path.join(dir, 'page.md'), '---\nlayout: page\n---\nText.\n');
    fs.writeFileSync(path.join(dir, 'node_modules', 'x', 'n.md'), '---\nbump: patch\n---\n- theirs\n');
    fs.writeFileSync(path.join(dir, 'link-escaping-351.md'), '---\ntitle: link escaping\nbump: patch\n---\n- x\n');
    fs.mkdirSync(path.join(dir, 'changes', 'old'));
    fs.writeFileSync(path.join(dir, 'changes', 'old', 'kept.md'), '---\nbump: patch\n---\n- z\n');
    fs.mkdirSync(path.join(dir, 'docs'));
    fs.writeFileSync(path.join(dir, 'docs', 'told.md'), '---\ntitle: told\nremovals: checked\n---\n- w\n');
    fs.writeFileSync(path.join(dir, 'docs', 'other.md'), '---\r\nbump: minor\r\n---\r\n- y\r\n');
    assert.deepEqual(strayNotes(tmp), [
      { file: 'packages/model-link/changes/old/kept.md', belongs: 'packages/model-link/changes/kept.md' },
      { file: 'packages/model-link/docs/other.md', belongs: 'packages/model-link/changes/other.md' },
      { file: 'packages/model-link/docs/told.md', belongs: 'packages/model-link/changes/told.md' },
      { file: 'packages/model-link/link-escaping-351.md', belongs: 'packages/model-link/changes/link-escaping-351.md' },
    ]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('every package changes folder keeps a README.md, tracked in git, that npm does not pack', () => {
  for (const d of packages) {
    const f = path.join(root, 'packages', d, 'changes', 'README.md');
    assert.ok(fs.existsSync(f), `packages/${d}/changes/README.md is there, so that git keeps the folder`);
    assert.match(
      fs.readFileSync(f, 'utf8'),
      /CONTRIBUTING\.md/,
      `packages/${d}/changes/README.md points to CONTRIBUTING.md`,
    );
  }
  if (fs.existsSync(path.join(root, '.git'))) {
    const tracked = execFileSync('git', ['ls-files', 'packages/*/changes/README.md'], { cwd: root, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    for (const d of packages) assert.ok(tracked.includes(`packages/${d}/changes/README.md`), `${d}'s is tracked`);
  }
  const packed = JSON.parse(
    execFileSync('npm', ['pack', '--dry-run', '--json', '--workspaces', '--ignore-scripts'], {
      cwd: root,
      encoding: 'utf8',
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'ignore'],
    }),
  );
  assert.equal(packed.length, packages.length, 'every package is packed');
  for (const p of packed) {
    const inChanges = p.files.map((f) => f.path.replace(/\\/g, '/')).filter((f) => /(^|\/)changes\//.test(f));
    assert.deepEqual(inChanges, [], `${p.name} packs nothing from its changes folder`);
  }
});
