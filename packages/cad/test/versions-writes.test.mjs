// cad's .versions/ folder is written, read and removed only inside the workspace, never through a link (issue #696).
// cad unpacks a released version of a design (a git tag, home/block@0.1.0) into .versions/<project>/<name>@<version>/
// to build it. A workspace cloned from someone else brings its tags, and may bring a .versions/ of its own holding
// links: .versions itself, a version's folder, a folder in its tree or one of its files a link to a place outside.
// `cad values home/block@0.1.0` (or check, build, status, link, history of a released design) then wrote files of the
// stranger's choosing outside the workspace, read a file from outside as the release's design, and could remove a
// folder outside named like block@0.1.0. Each is now refused, naming the link, with nothing written or removed. The
// same guard keeps .cache/ (cache-writes.test.mjs, issue #633). On Windows a folder's link is made as a junction,
// which needs no extra rights; a test that needs a file's link is skipped where the system won't make one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { workspace, object, remove } from './helpers.mjs';

const WINDOWS = process.platform === 'win32';
// A link to a folder: a junction on Windows (no extra rights needed), a symbolic link elsewhere
const folderLink = (to, at) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(to, at, WINDOWS ? 'junction' : 'dir');
};
// A link to a file, or false where the system won't make one (Windows without the rights)
const fileLink = (to, at) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  try {
    fs.symlinkSync(to, at, 'file');
    return true;
  } catch (e) {
    if (WINDOWS && e.code === 'EPERM') return false;
    throw e;
  }
};

// A workspace in git with one object, block, released as home/block@0.1.0 (tagged as cad release tags it), and a
// folder outside it. -> the release's commit id as cad reads it (what .versions/…/.tag holds)
function released() {
  const w = workspace();
  const elsewhere = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-elsewhere-')));
  object(
    w.ws,
    'home/block',
    { name: 'block', title: 'Block', version: '0.1.0', variables: { side: { value: 10, unit: 'mm', rule: 'A side' } } },
    "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.side, v.side, v.side] }) }\n",
  );
  fs.writeFileSync(path.join(w.ws, 'projects/home/project.json'), JSON.stringify({ name: 'home', objects: ['block'] }));
  fs.writeFileSync(path.join(w.ws, '.gitignore'), 'node_modules\n.cache\n.versions\n.trusted.json\n');
  const git = (...a) => execFileSync('git', a, { cwd: w.ws, encoding: 'utf8', stdio: 'pipe' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  git('add', '-A');
  git('commit', '-q', '-m', 'The block');
  git('tag', '-a', 'home/block@0.1.0', '-m', 'first: The block');
  const id = git('rev-parse', '--verify', 'refs/tags/home/block@0.1.0');
  const at = (...p) => path.join(w.ws, '.versions', ...p);
  const out = (...p) => path.join(elsewhere, ...p);
  return {
    ...w,
    id,
    at,
    out,
    // what is outside, every file in it with its text
    outside: () =>
      Object.fromEntries(
        fs
          .readdirSync(elsewhere, { recursive: true })
          .map(String)
          .filter((f) => fs.statSync(out(f)).isFile())
          .map((f) => [f.split(path.sep).join('/'), fs.readFileSync(out(f), 'utf8')])
          .sort(),
      ),
    done: () => {
      w.done();
      remove(elsewhere);
    },
  };
}

// A release's folder, as it would be in a cloned workspace: stamped with the release's id, so cad uses it as it is
const stamped = (dir, id) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '.tag'), id);
};

test('a release is unpacked into .versions/ and used as before when nothing there is a link', () => {
  const { cad, at, done } = released();
  try {
    assert.match(cad('values', 'home/block@0.1.0'), /side +10 mm/);
    assert.ok(fs.lstatSync(at('home', 'block@0.1.0', 'projects', 'home', 'objects', 'block.js')).isFile());
    assert.match(cad('values', 'home/block@0.1.0'), /side +10 mm/, 'and again, from the folder already there');
    assert.deepEqual(
      fs.readdirSync(at('home', 'block@0.1.0', 'projects', 'home', 'objects')).sort(),
      ['block.js', 'block.json'],
      'no half-written file is left beside them',
    );
  } finally {
    done();
  }
});

test('(a) .versions that is a link to a folder outside: nothing is written there', () => {
  const { ws, cad, out, outside, done } = released();
  try {
    folderLink(out(), path.join(ws, '.versions'));
    const said = cad.refused(/\.versions is a link \(or not the plain/, 'values', 'home/block@0.1.0');
    assert.doesNotMatch(said, /side +10 mm/);
    assert.deepEqual(outside(), {}, 'nothing written outside the workspace');
    assert.ok(fs.lstatSync(path.join(ws, '.versions')).isSymbolicLink(), 'the link is left as it is');
  } finally {
    done();
  }
});

test("(b) a project's or a version's folder that is a link, stamped as the release: nothing is written through it", () => {
  const { cad, at, out, outside, id, done } = released();
  try {
    // the version's folder
    stamped(out('v'), id);
    folderLink(out('v'), at('home', 'block@0.1.0'));
    cad.refused(
      new RegExp(`\\.versions.home.block@0\\.1\\.0 is a link \\(or not the plain`),
      'values',
      'home/block@0.1.0',
    );
    assert.deepEqual(outside(), { 'v/.tag': id }, 'nothing written outside the workspace');
    fs.unlinkSync(at('home', 'block@0.1.0'));
    // the project's folder in .versions/
    stamped(out('p', 'block@0.1.0'), id);
    remove(at('home'));
    folderLink(out('p'), at('home'));
    cad.refused(/\.versions.home is a link \(or not the plain/, 'status');
    cad.refused(/\.versions.home is a link \(or not the plain/, 'values', 'home/block@0.1.0');
    assert.deepEqual(outside(), { 'p/block@0.1.0/.tag': id, 'v/.tag': id }, 'nothing written outside the workspace');
  } finally {
    done();
  }
});

test("(c) a folder inside a version's tree that is a link: nothing is written through it", () => {
  const { cad, at, out, outside, id, done } = released();
  try {
    stamped(at('home', 'block@0.1.0'), id);
    folderLink(out(), at('home', 'block@0.1.0', 'projects', 'home', 'objects'));
    cad.refused(
      /\.versions.home.block@0\.1\.0.projects.home.objects is a link \(or not the plain/,
      'values',
      'home/block@0.1.0',
    );
    assert.deepEqual(outside(), {}, 'nothing written outside the workspace');
  } finally {
    done();
  }
});

test("(d) a file of a version's tree that is a link to a file outside not there yet: it is not made", (t) => {
  const { cad, at, out, outside, id, done } = released();
  try {
    stamped(at('home', 'block@0.1.0'), id);
    if (!fileLink(out('planted.js'), at('home', 'block@0.1.0', 'projects', 'home', 'objects', 'block.js')))
      return t.skip('this system makes no link to a file without extra rights');
    cad.refused(
      /\.versions.home.block@0\.1\.0.projects.home.objects.block\.js is a link \(or not the plain/,
      'values',
      'home/block@0.1.0',
    );
    assert.deepEqual(outside(), {}, 'nothing written outside the workspace');
  } finally {
    done();
  }
});

test("a file of a version's tree that is a link to a file outside is not read as the release's", (t) => {
  const { cad, at, out, id, done } = released();
  try {
    fs.writeFileSync(out('mine.js'), 'export const secret = 1\n');
    stamped(at('home', 'block@0.1.0'), id);
    if (!fileLink(out('mine.js'), at('home', 'block@0.1.0', 'projects', 'home', 'objects', 'block.js')))
      return t.skip('this system makes no link to a file without extra rights');
    cad.refused(/block\.js is a link \(or not the plain/, 'values', 'home/block@0.1.0');
    assert.equal(fs.readFileSync(out('mine.js'), 'utf8'), 'export const secret = 1\n');
  } finally {
    done();
  }
});

test('(e) a folder outside is never removed through .versions or a link in it', () => {
  const { ws, cad, at, out, outside, done } = released();
  try {
    // .versions a link: the folder outside named like the release, not stamped as it, would be removed and made again
    fs.mkdirSync(out('home', 'block@0.1.0'), { recursive: true });
    fs.writeFileSync(out('home', 'block@0.1.0', 'keep.txt'), 'my own file\n');
    folderLink(out(), path.join(ws, '.versions'));
    cad.refused(/\.versions is a link \(or not the plain/, 'values', 'home/block@0.1.0');
    assert.deepEqual(outside(), { 'home/block@0.1.0/keep.txt': 'my own file\n' }, 'the folder outside is kept');
    fs.unlinkSync(path.join(ws, '.versions'));
    // the version's folder a link to a folder outside, not stamped: refused, the folder outside kept, the link too
    folderLink(out('home', 'block@0.1.0'), at('home', 'block@0.1.0'));
    cad.refused(/\.versions.home.block@0\.1\.0 is a link \(or not the plain/, 'values', 'home/block@0.1.0');
    assert.deepEqual(outside(), { 'home/block@0.1.0/keep.txt': 'my own file\n' }, 'the folder outside is kept');
    fs.unlinkSync(at('home', 'block@0.1.0'));
    // a folder inside a stale version's folder that is a link: the stale folder is made afresh, and what the link led
    // to is left as it was (only the link goes)
    fs.mkdirSync(at('home', 'block@0.1.0'), { recursive: true });
    fs.writeFileSync(at('home', 'block@0.1.0', '.tag'), 'another release');
    folderLink(out('home'), at('home', 'block@0.1.0', 'projects'));
    assert.match(cad('values', 'home/block@0.1.0'), /side +10 mm/);
    assert.deepEqual(outside(), { 'home/block@0.1.0/keep.txt': 'my own file\n' }, 'the folder outside is kept');
    assert.ok(fs.lstatSync(at('home', 'block@0.1.0', 'projects')).isDirectory(), 'made again, as a folder');
  } finally {
    done();
  }
});
