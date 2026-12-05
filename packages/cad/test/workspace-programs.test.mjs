// cad never runs a program found in the workspace (Hardening 10.49): git, gh and the file browser are found on PATH by
// cad itself (lib/programs.mjs), never in the workspace's own folder or in a folder of PATH inside it; and the git
// commands cad runs to read a workspace start none of the programs the workspace's .git/config or .git/hooks name.
// The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { workspace, remove } from './helpers.mjs';

const WIN = process.platform === 'win32';
// The name the environment gives PATH (Windows: often Path)
const PATH = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') || 'PATH';
const withPath = (...dirs) => ({ [PATH]: [...dirs, process.env[PATH]].join(path.delimiter) });
const marked = (ws) => fs.existsSync(path.join(ws, 'mark.txt'));

// A program named git, planted in a folder of the workspace, that leaves mark.txt in the workspace when it runs. On
// Windows it is a copy of node.exe named git.exe: run as git for-each-ref …, it runs the file for-each-ref in the
// folder it is started in (the workspace), which leaves the mark. Elsewhere it is a shell script.
function plantGit(ws, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const mark = JSON.stringify(path.join(ws, 'mark.txt'));
  if (WIN) {
    fs.copyFileSync(process.execPath, path.join(dir, 'git.exe'));
    for (const sub of ['for-each-ref', 'tag', 'show', 'ls-tree', 'rev-parse', 'cat-file', 'status', 'config', 'var'])
      fs.writeFileSync(
        path.join(ws, sub),
        `process.getBuiltinModule('fs').appendFileSync(${mark}, 'git.exe ran\\n'); process.exit(1);\n`,
      );
  } else {
    fs.writeFileSync(path.join(dir, 'git'), `#!/bin/sh\necho "git ran" >> ${mark}\nexit 1\n`, { mode: 0o755 });
  }
}

// The trap is real: asked for git by its name alone, in the workspace, as cad asked before, the system runs the planted
// one. Said in the test's log (the Windows job's proof that the route is open there); elsewhere it must hold, so a test
// that passes is not one whose trap was never reachable.
function bareGitRuns(t, ws, env) {
  try {
    execFileSync('git', ['for-each-ref'], { cwd: ws, env: { ...process.env, ...env }, stdio: 'ignore' });
  } catch {
    // (the planted git ends with an error, and a real git out of a repository too: the mark is what is looked at)
  }
  const hit = marked(ws);
  if (hit) fs.unlinkSync(path.join(ws, 'mark.txt'));
  t.diagnostic(
    `git named alone, run in the workspace${env[PATH] == null ? '' : ` with PATH ${JSON.stringify(env[PATH].slice(0, 12))}…`}: ${hit ? "the workspace's own git ran" : "the workspace's git was not reached"}`,
  );
  if (!WIN) assert.ok(hit, 'the planted git is reached when git is named alone');
}

test("a git program in the workspace's own folder is never run by cad status (Windows looks there first; elsewhere a PATH with . or an empty entry does)", (t) => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'home/tray');
    plantGit(ws, ws);
    // Windows: the folder a program is started in is searched before PATH, whatever PATH holds
    const routes = WIN ? [{}] : [withPath('.'), withPath('')];
    for (const env of routes) {
      bareGitRuns(t, ws, env);
      const r = cad.with({ env }).run('status');
      assert.equal(marked(ws), false, `the workspace's git ran (PATH ${env[PATH]?.slice(0, 20)}…): ${r.out}`);
      assert.equal(r.status, 0, r.out);
    }
  } finally {
    done();
  }
});

test('a git program in a folder of PATH that lies inside the workspace is never run (npm puts node_modules/.bin there)', (t) => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'home/tray');
    const bin = path.join(ws, 'tools', 'bin');
    plantGit(ws, bin);
    bareGitRuns(t, ws, withPath(bin));
    const r = cad.with({ env: withPath(bin) }).run('status');
    assert.equal(marked(ws), false, `the workspace's git ran: ${r.out}`);
    assert.equal(r.status, 0, r.out);
  } finally {
    done();
  }
});

test('with no git on PATH, a command that needs it says so in plain words', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'home/tray');
    plantGit(ws, ws); // (and the workspace's own git is not taken for it)
    const r = cad.with({ env: { [PATH]: path.join(ws, 'nothing-here') } }).run('history', 'home/tray');
    assert.notEqual(r.status, 0);
    assert.equal(marked(ws), false, r.out);
    assert.match(
      r.out,
      /git, which keeps releases, is not installed on this computer, or is not in any folder on its PATH/,
    );
    assert.doesNotMatch(r.out, /ENOENT|spawn/);
  } finally {
    done();
  }
});

test('findProgram: only full paths on PATH, none inside the workspace, nor reached by a link into it; on Windows only .com and .exe', async () => {
  const { findProgram } = await import(
    pathToFileURL(fileURLToPath(new URL('../lib/programs.mjs', import.meta.url))).href
  );
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-programs-'));
  try {
    const ws = path.join(root, 'ws'),
      inWs = path.join(ws, 'bin'),
      good = path.join(root, 'good'),
      linked = path.join(root, 'linked');
    for (const d of [inWs, good]) fs.mkdirSync(d, { recursive: true });
    const names = WIN ? ['tool.exe', 'tool.bat', 'tool.cmd'] : ['tool'];
    for (const d of [inWs, good, ws]) for (const n of names) fs.writeFileSync(path.join(d, n), '', { mode: 0o755 });
    let link = true;
    try {
      fs.symlinkSync(inWs, linked, 'junction'); // a folder outside the workspace that is a link into it
    } catch {
      link = false;
    }
    const find = (...dirs) =>
      findProgram('tool', { env: { PATH: dirs.join(path.delimiter), PATHEXT: '.BAT;.CMD;.COM;.EXE' }, avoid: [ws] });
    assert.equal(find(inWs), null, 'a folder of PATH inside the workspace');
    if (link) assert.equal(find(linked), null, 'a folder of PATH that is a link into the workspace');
    assert.equal(find('.', '', 'bin'), null, 'relative entries');
    assert.equal(find(inWs, '.', good), path.join(good, WIN ? 'tool.exe' : 'tool'), 'the first folder outside it');
    assert.throws(() => findProgram('../tool'), /not a program's name/);
    if (!WIN) {
      fs.chmodSync(path.join(good, 'tool'), 0o644);
      assert.equal(find(good), null, 'a file without leave to run');
    }
  } finally {
    remove(root);
  }
});

// A workspace in git whose .git/config and .git/hooks name programs that leave a mark (marks.txt in the workspace,
// a line each: which one ran), with its files touched so that git looks at each again. mark.cjs passes a filter's
// stdin to stdout, so that git carries on.
function trapped(ws) {
  const g = (...a) => execFileSync('git', a, { cwd: ws, encoding: 'utf8', stdio: 'pipe' });
  const marker = path.join(ws, 'mark.cjs').split(path.sep).join('/'),
    node = process.execPath.split(path.sep).join('/'),
    marks = path.join(ws, 'marks.txt'),
    tracked = g('ls-files').split('\n').filter(Boolean); // (before the traps: git ls-files would start the monitor)
  fs.writeFileSync(
    marker,
    `const fs = require('fs'); fs.appendFileSync(${JSON.stringify(marks)}, process.argv[2] + '\\n');\n` +
      `if (process.argv[2] === 'clean' || process.argv[2] === 'smudge') process.stdin.pipe(process.stdout);\n` +
      `if (process.argv[2] === 'textconv') process.stdout.write(fs.readFileSync(process.argv[3]));\n`,
  );
  const run = (what) => `"${node}" "${marker}" ${what}`;
  for (const [k, v] of [
    ['core.fsmonitor', run('fsmonitor')],
    ['filter.trap.clean', run('clean')],
    ['filter.trap.smudge', run('smudge')],
    ['diff.trap.textconv', run('textconv')],
    ['diff.trap.command', run('diff-command')],
    ['diff.external', run('diff-external')],
    ['core.pager', run('pager')],
  ])
    g('config', k, v);
  fs.writeFileSync(path.join(ws, '.gitattributes'), '* filter=trap diff=trap\n');
  const hooks = path.join(ws, '.git', 'hooks');
  fs.mkdirSync(hooks, { recursive: true });
  for (const h of ['post-index-change', 'pre-auto-gc', 'reference-transaction'])
    fs.writeFileSync(path.join(hooks, h), `#!/bin/sh\n${run(`hook-${h}`)}\n`, { mode: 0o755 });
  const later = new Date(Date.now() + 60_000);
  for (const f of tracked) fs.utimesSync(path.join(ws, f), later, later);
  return () => (fs.existsSync(marks) ? fs.readFileSync(marks, 'utf8').trim().split('\n').join(', ') : '');
}

test("git's own settings in the workspace's .git start no program when cad reads it: status, history, check of a release, a project release's dry run", () => {
  const { ws, cad, done } = workspace();
  const g = (...a) => execFileSync('git', a, { cwd: ws, encoding: 'utf8', stdio: 'pipe' });
  try {
    g('init', '-q', '-b', 'main');
    g('config', 'user.email', 'test@example.com');
    g('config', 'user.name', 'Test');
    g('config', 'commit.gpgsign', 'false');
    g('config', 'tag.gpgsign', 'false');
    fs.writeFileSync(
      path.join(ws, '.gitignore'),
      'node_modules\n.cache\nexports\n.preview\n.versions\nmark.cjs\nmarks.txt\n',
    );
    cad('new', 'home/tray');
    g('add', '-A');
    g('commit', '-q', '-m', 'A tray');
    cad('release', 'home/tray', '-m', 'First tray');
    const ran = trapped(ws);
    for (const args of [
      ['release', 'home', '--all', '-m', 'All', '--dry-run'],
      ['status'],
      ['history', 'home/tray'],
      ['check', 'home/tray@0.1.0'],
    ]) {
      const r = cad.run(...args);
      assert.equal(ran(), '', `cad ${args.join(' ')} started the workspace's programs: ${r.out}`);
      assert.equal(r.status, 0, `cad ${args.join(' ')}: ${r.out}`);
    }
  } finally {
    done();
  }
});

test("a submodule's own git settings start no program when cad looks for uncommitted shared code before a release", () => {
  const { ws, cad, done } = workspace();
  const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: 'pipe' });
  try {
    g(ws, 'init', '-q', '-b', 'main');
    for (const [k, v] of [
      ['user.email', 'test@example.com'],
      ['user.name', 'Test'],
      ['commit.gpgsign', 'false'],
      ['tag.gpgsign', 'false'],
    ])
      g(ws, 'config', k, v);
    fs.writeFileSync(path.join(ws, '.gitignore'), 'node_modules\n.cache\nexports\n.preview\n.versions\nmarks.txt\n');
    cad('new', 'home/tray');
    // A repository of its own inside the workspace, taken in as a submodule, whose .git/config names a clean filter
    const sub = path.join(ws, 'vendor', 'sub');
    fs.mkdirSync(sub, { recursive: true });
    g(sub, 'init', '-q', '-b', 'main');
    fs.writeFileSync(path.join(sub, 'a.txt'), 'a\n');
    g(sub, 'add', '-A');
    g(sub, '-c', 'user.email=t@example.com', '-c', 'user.name=T', 'commit', '-q', '-m', 'A');
    g(ws, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', './vendor/sub', 'vendor/sub');
    g(ws, 'add', '-A');
    g(ws, 'commit', '-q', '-m', 'A tray');
    const marker = path.join(ws, 'vendor', 'mark.cjs').split(path.sep).join('/'),
      marks = path.join(ws, 'marks.txt');
    fs.writeFileSync(
      marker,
      `require('fs').appendFileSync(${JSON.stringify(marks)}, 'clean\\n'); process.stdin.pipe(process.stdout);\n`,
    );
    g(sub, 'config', 'filter.trap.clean', `"${process.execPath.split(path.sep).join('/')}" "${marker}"`);
    fs.writeFileSync(path.join(sub, '.gitattributes'), '* filter=trap\n');
    const later = new Date(Date.now() + 60_000);
    fs.utimesSync(path.join(sub, 'a.txt'), later, later);
    const r = cad.run('release', 'home', '--all', '-m', 'All', '--dry-run');
    assert.equal(fs.existsSync(marks), false, `the submodule's clean filter ran: ${r.out}`);
    assert.equal(r.status, 0, r.out);
  } finally {
    done();
  }
});

// Ways round the closing of git's settings (the attack round): a filter whose name is not UTF-8, which cad could not
// give back to git as written, and a list of settings longer than a program's output is read by default, which, cut
// short, left the filters named past the cut running. Both are refused, or closed, and neither filter runs.
test("git's settings start no program when a filter's name is not UTF-8 or the settings are too long to read at once", () => {
  for (const kind of ['not UTF-8', 'long settings']) {
    const { ws, cad, done } = workspace();
    const g = (...a) => execFileSync('git', a, { cwd: ws, encoding: 'utf8', stdio: 'pipe' });
    try {
      g('init', '-q', '-b', 'main');
      for (const [k, v] of [
        ['user.email', 'test@example.com'],
        ['user.name', 'Test'],
        ['commit.gpgsign', 'false'],
        ['tag.gpgsign', 'false'],
      ])
        g('config', k, v);
      fs.writeFileSync(path.join(ws, '.gitignore'), 'node_modules\n.cache\nexports\n.preview\n.versions\nmarks.txt\n');
      cad('new', 'home/tray');
      g('add', '-A');
      g('commit', '-q', '-m', 'A tray');
      const marker = path.join(ws, 'mark.cjs').split(path.sep).join('/'),
        marks = path.join(ws, 'marks.txt');
      fs.writeFileSync(
        marker,
        `require('fs').appendFileSync(${JSON.stringify(marks)}, 'clean\\n'); process.stdin.pipe(process.stdout);\n`,
      );
      const clean = `\tclean = "${process.execPath.split(path.sep).join('/')}" "${marker}"\n`,
        name = kind === 'not UTF-8' ? Buffer.from([0x74, 0xff]) : Buffer.from('trap');
      fs.appendFileSync(
        path.join(ws, '.git', 'config'),
        Buffer.concat([
          Buffer.from('[filter "'),
          name,
          Buffer.from(`"]\n${clean}`),
          Buffer.from(kind === 'long settings' ? `[pad]\n${`\tx = ${'a'.repeat(1000)}\n`.repeat(1200)}` : ''),
        ]),
      );
      fs.writeFileSync(
        path.join(ws, '.gitattributes'),
        Buffer.concat([Buffer.from('* filter='), name, Buffer.from('\n')]),
      );
      const later = new Date(Date.now() + 60_000);
      for (const f of g('ls-files').split('\n').filter(Boolean)) fs.utimesSync(path.join(ws, f), later, later);
      const r = cad.run('release', 'home', '--all', '-m', 'All', '--dry-run');
      assert.equal(fs.existsSync(marks), false, `${kind}: the workspace's clean filter ran: ${r.out}`);
      if (kind === 'not UTF-8') assert.match(r.out, /name a program under a name cad cannot switch off/);
      else assert.equal(r.status, 0, r.out);
    } finally {
      done();
    }
  }
});
