// npm create rulecad's options: each is read as given (--machine=arm too), a misspelt option or a stray word is refused,
// an option npm kept for itself (one given before --) stops with the fix, and a refused value leaves no folder behind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CREATE = fileURLToPath(new URL('../index.mjs', import.meta.url));

// The initializer as npm runs it, with no npm_config_ settings of its own unless a test gives them, and no terminal
function create(root, args, env = {}) {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^npm_config_/i.test(k)));
  const r = spawnSync(process.execPath, [CREATE, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...clean, RULECAD_LOCAL: '', ...env },
    timeout: 8 * 60_000,
    killSignal: 'SIGKILL',
  });
  return { ...r, out: r.stdout + r.stderr };
}

function inTemp(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'create-options-'));
  try {
    fn(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const pkg = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));

test('--machine=arm makes the arm, with the arm as its check script and manifold-3d to build it', () =>
  inTemp((root) => {
    const r = create(root, ['my-arm', '--machine=arm', '--sheet=a4', '--no-install']);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /A4 sheet/);
    assert.ok(fs.existsSync(path.join(root, 'my-arm/projects/arm/assemblies/arm.json')), r.out);
    assert.equal(pkg(path.join(root, 'my-arm')).scripts.check, 'cad check arm/arm');
    assert.match(pkg(path.join(root, 'my-arm')).dependencies['manifold-3d'] ?? '', /^\^3\./);
  }));

test('the leg and the frame list manifold-3d and check their own start', () =>
  inTemp((root) => {
    for (const [machine, start] of [
      ['leg', 'leg/stand'],
      ['frame', 'frame/box'],
    ]) {
      const r = create(root, [machine, '--machine', machine, '--no-install']);
      assert.equal(r.status, 0, r.out);
      const p = pkg(path.join(root, machine));
      assert.equal(p.scripts.check, `cad check ${start}`);
      assert.match(p.dependencies['manifold-3d'] ?? '', /^\^3\./, machine);
    }
    const r = create(root, ['plain', '--no-install']);
    assert.equal(pkg(path.join(root, 'plain')).scripts.check, 'cad check home/soap-tray', r.out);
  }));

test('a misspelt option and a second bare word are refused in one line, with nothing written', () =>
  inTemp((root) => {
    const misspelt = create(root, ['my-arm', '--machien', 'arm', '--no-install']);
    assert.equal(misspelt.status, 1, misspelt.out);
    assert.match(misspelt.stderr, /--machien isn't an option of npm create rulecad/);
    assert.doesNotMatch(misspelt.stderr, /\n./, 'one line');
    const two = create(root, ['one', 'two', '--no-install']);
    assert.equal(two.status, 1, two.out);
    assert.match(two.stderr, /"two"/);
    assert.deepEqual(fs.readdirSync(root), [], 'no folder made');
  }));

test('an option npm kept for itself (given before --) stops with the fix, and nothing is written', () =>
  inTemp((root) => {
    // npm create rulecad my-arm --machine arm: npm keeps --machine as its own setting and passes [my-arm, arm]
    for (const [args, env, named] of [
      [['my-arm', 'arm'], { npm_config_machine: 'true' }, /--machine/],
      [['my-arm'], { npm_config_machine: 'arm' }, /--machine/],
      [['my-arm'], { npm_config_install: 'false' }, /--no-install/],
      [['my-arm', 'a4'], { npm_config_sheet: 'true' }, /--sheet/],
    ]) {
      const r = create(root, args, env);
      assert.equal(r.status, 1, r.out);
      assert.match(r.stderr, named);
      assert.match(r.stderr, /put -- before the options, as npm create rulecad my-arm -- --machine arm/);
      assert.doesNotMatch(r.stderr.trim(), /\n/, 'one line');
    }
    assert.deepEqual(fs.readdirSync(root), [], 'no folder made');
  }));

test('a refused value leaves no folder behind, so the retry works', () =>
  inTemp((root) => {
    for (const [a, said] of [
      [['--machine', 'arm', '--sheet', 'a3'], /--sheet is a5, a4/],
      [['--machine', 'arm', '--accuracy=-1'], /--accuracy is a number of mm above 0/],
      [['--machine', 'arm', '--accuracy', 'Infinity'], /--accuracy is a number of mm above 0/],
      [['--machine', 'arm', '--accuracy', '-1'], /--accuracy/],
      [['--machine', 'leg', '--robot', 'heavy'], /--robot is the robot's weight in kg/],
      [['--machine', 'leg', '--robot', '500'], /--robot is the robot's weight in kg, above 0 and at most 4\.2/],
      [['--machine', 'hexapod'], /--machine is arm, leg or frame/],
      [['--share', 'short'], /--share is gist or long/],
    ]) {
      const r = create(root, ['ws', '--no-install', ...a]);
      assert.equal(r.status, 1, `${a.join(' ')}: ${r.out}`);
      assert.match(r.stderr, said);
      assert.ok(!fs.existsSync(path.join(root, 'ws')), `${a.join(' ')} left a folder`);
    }
    const ok = create(root, ['ws', '--no-install', '--machine', 'leg', '--robot', '4.2']);
    assert.equal(ok.status, 0, ok.out);
  }));

test('a folder holding only .git is taken; a file is said to be a file; a folder with files is refused', () =>
  inTemp((root) => {
    fs.mkdirSync(path.join(root, 'cloned/.git'), { recursive: true });
    fs.writeFileSync(path.join(root, 'cloned/.DS_Store'), '');
    const r = create(root, ['cloned', '--no-install']);
    assert.equal(r.status, 0, r.out);
    assert.ok(fs.existsSync(path.join(root, 'cloned/projects/home')));
    fs.writeFileSync(path.join(root, 'afile'), 'x');
    const file = create(root, ['afile', '--no-install']);
    assert.equal(file.status, 1, file.out);
    assert.match(file.stderr, /afile is a file/);
    assert.doesNotMatch(file.stderr, /ENOTDIR|at /);
    const again = create(root, ['cloned', '--no-install']);
    assert.equal(again.status, 1);
    assert.match(again.stderr, /isn't empty/);
  }));

test('made in the current folder: no empty cd line, and the README names it only in its heading', () =>
  inTemp((root) => {
    const here = path.join(root, 'NAME-tray');
    fs.mkdirSync(here);
    const r = create(here, ['.', '--no-install']);
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.stdout, /cd\s*\n/, r.stdout);
    assert.match(r.stdout, /npx cad check home\/soap-tray/);
    const readme = fs.readFileSync(path.join(here, 'README.md'), 'utf8');
    assert.match(readme, /^# NAME-tray\r?\n/);
    const template = fs.readFileSync(fileURLToPath(new URL('../template/README.md', import.meta.url)), 'utf8');
    assert.equal(
      readme.slice(readme.indexOf('\n')),
      template.slice(template.indexOf('\n')),
      'only the heading changes',
    );
  }));
