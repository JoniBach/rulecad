// The dimension diff (scripts/dimension-diff.mjs) accounts for every object: one whose build fails the same way at
// both commits, or that is not measured at either, is listed as not compared with why, never counted as alike, so the
// summary's counts add up. Each commit is built with the dependencies its own package-lock.json names, or the summary
// says it was not. The copies of commits it makes in the temporary folder are its own checkout's, are made again when
// their links lead nowhere, and are removed when unused for a day (or at once with --clean).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ROOT,
  treeOf,
  compare,
  tally,
  markdown,
  materialise,
  cleanCopies,
  removeCopy,
  dependenciesFor,
  dependenciesNote,
  tmpFolder,
} from '../scripts/dimension-diff.mjs';

const body = (volume) => ({ values: {}, parts: { body: { volume, size: [1, 1, 1] } } });
const stopped = { error: 'not measured: its build passed 8192 MB (it held 9000 MB when stopped)', memory: 8192 };
const fails = { error: 'no rule "clearence" in m4' };

test('an object failing the same way at both commits is not compared, with its message, and the counts add up', () => {
  // as the review's scratch: one not measured at either commit, one failing alike, one fine (and one differing)
  const objects = (k) => [
    { id: 'w/p/a', key: `a${k}` },
    { id: 'w/p/b', key: `b${k}` },
    { id: 'w/p/c', key: `c${k}` },
    { id: 'w/p/d', key: `d${k}` },
  ];
  const at = (d) =>
    new Map([
      ['w/p/a', stopped],
      ['w/p/b', fails],
      ['w/p/c', body(1)],
      ['w/p/d', body(d)],
    ]);
  const r = compare({ objects: objects(1), measures: at(1) }, { objects: objects(2), measures: at(2) });
  assert.equal(r.same, 1, 'only the fine one is alike: a failure at both is not a match');
  assert.deepEqual(r.notCompared, [
    { id: 'w/p/a', why: stopped.error },
    { id: 'w/p/b', why: 'its build fails the same way at both commits: no rule "clearence" in m4' },
  ]);
  const t = tally({
    from: 'base',
    to: 'head',
    objects: { from: objects(1), to: objects(2) },
    measured: { from: at(1), to: at(2) },
  });
  assert.deepEqual(t.notMeasured, [
    { id: 'w/p/a', why: stopped.error },
    { id: 'w/p/b', why: 'its build fails the same way at both commits: no rule "clearence" in m4' },
  ]);
  assert.deepEqual([t.total, t.compared, t.unchanged, t.same, t.differ], [4, 2, 0, 1, 1]);
  assert.equal(t.unchanged + t.same + t.differ, t.compared, 'the compared ones add up');
  assert.equal(t.compared + t.notMeasured.length, t.total, 'and with those not compared, every object');
  assert.equal(t.unfinished, 1, 'the one stopped for its memory leaves the run unfinished; the failing one does not');
  const md = markdown(t).split('\n');
  assert.equal(md[0], 'Dimension diff, base to head: 2 of 4 objects compared.');
  assert.match(md[2], /^0 made from the same files at both, 1 built again alike, 1 differ, 2 not compared \(/);
  assert.ok(md.includes('Not compared (2): the table says nothing of these.'), md.join('\n'));
  assert.ok(
    md.includes('- w/p/b: its build fails the same way at both commits: no rule "clearence" in m4'),
    md.join('\n'),
  );
});

test('a build failing at one commit only, or differently at each, is a row: it differs', () => {
  const objects = (k) => [{ id: 'w/p/o', key: `o${k}` }];
  const rows = (x, y) =>
    compare(
      { objects: objects(1), measures: new Map([['w/p/o', x]]) },
      { objects: objects(2), measures: new Map([['w/p/o', y]]) },
    );
  assert.deepEqual(
    rows(body(1), fails).rows.map((r) => [r.what, r.from, r.to]),
    [['the build', 'builds', `fails: ${fails.error}`]],
  );
  const other = rows(fails, { error: 'no rule "clearance" in m5' });
  assert.equal(other.rows.length, 1);
  assert.deepEqual(other.notCompared, []);
});

test('each commit is built with the dependencies its own lock names, or says why not', () => {
  const tree = (lock) => new Map([['package-lock.json', lock]]);
  const installed = 'a'.repeat(40);
  const was = process.env.DIMENSION_DIFF_SAME_DEPS;
  delete process.env.DIMENSION_DIFF_SAME_DEPS;
  try {
    let asked = 0;
    const install = () => {
      asked++;
      return '/deps/b';
    };
    assert.deepEqual(dependenciesFor('head', tree(installed), { install, installed }), { root: ROOT, own: true });
    assert.equal(asked, 0, 'the lock this checkout installed: its own node_modules, nothing installed');
    assert.deepEqual(dependenciesFor('base', tree('b'.repeat(40)), { install, installed }), {
      root: '/deps/b',
      own: true,
    });
    assert.equal(asked, 1, 'another lock: installed');
    const failed = dependenciesFor('base', tree('b'.repeat(40)), {
      install: () => {
        throw Object.assign(new Error('Command failed: npm ci'), {
          stderr: 'npm warn old\nnpm error network request failed\n',
        });
      },
      installed,
    });
    assert.deepEqual(failed, {
      root: ROOT,
      own: false,
      why: 'installing its own with npm ci failed: npm error network request failed',
    });
    process.env.DIMENSION_DIFF_SAME_DEPS = '1';
    const same = dependenciesFor('base', tree('b'.repeat(40)), { install, installed });
    assert.equal(asked, 1, 'DIMENSION_DIFF_SAME_DEPS: nothing installed');
    assert.equal(same.own, false);
    assert.match(same.why, /DIMENSION_DIFF_SAME_DEPS=1/);
  } finally {
    if (was == null) delete process.env.DIMENSION_DIFF_SAME_DEPS;
    else process.env.DIMENSION_DIFF_SAME_DEPS = was;
  }
});

test('the summary says when the locks differ, and which commit was not built with its own', () => {
  const note = (used, locks = { from: 'x', to: 'y' }) => dependenciesNote({ from: 'base', to: 'head', locks, used });
  assert.equal(note({}, { from: 'x', to: 'x' }), null, 'the same lock: nothing to say');
  assert.match(note({ from: { own: true }, to: { own: true } }), /each was built with the dependencies its own lock/);
  assert.match(note({}), /each was built with the dependencies its own lock/, 'measures read back were built so');
  const other = note({
    from: { own: false, why: 'installing its own with npm ci failed: offline' },
    to: { own: true },
  });
  assert.match(other, /but base was built with this checkout's, not its own \(installing its own with npm ci failed/);
  assert.match(other, /a change in a dependency does not show in this table/);
});

// A folder of its own for the copies, for one test
const scratchTmp = (t) => {
  const was = process.env.DIMENSION_DIFF_TMP;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-dd-tmp-'));
  process.env.DIMENSION_DIFF_TMP = dir;
  t.after(() => {
    if (was == null) delete process.env.DIMENSION_DIFF_TMP;
    else process.env.DIMENSION_DIFF_TMP = was;
    for (const e of fs.readdirSync(dir)) removeCopy(path.join(dir, e));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
};

test('a copy is its own checkout’s, and one whose links lead nowhere (its checkout removed) is made again', (t) => {
  const tmp = scratchTmp(t);
  assert.equal(tmpFolder(), tmp);
  const tree = treeOf('HEAD');
  const slow = path.join(tmp, 'slow');
  // another checkout's dependencies: a folder with a node_modules of its own
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-dd-other-'));
  t.after(() => fs.rmSync(other, { recursive: true, force: true }));
  fs.mkdirSync(path.join(other, 'node_modules', 'manifold-3d'), { recursive: true });
  const theirs = materialise('HEAD', tree, slow, { root: other });
  const ours = materialise('HEAD', tree, slow);
  assert.notEqual(theirs, ours, 'two checkouts with the same files make two copies');
  const manifold = path.join(ours, 'node_modules', 'manifold-3d');
  assert.equal(fs.realpathSync(manifold), fs.realpathSync(path.join(ROOT, 'node_modules', 'manifold-3d')));
  // the copy's link to a dependency left leading nowhere, as when the checkout it was made from is removed
  fs.unlinkSync(manifold);
  fs.symlinkSync(path.join(other, 'gone', 'manifold-3d'), manifold, 'junction');
  assert.equal(fs.existsSync(manifold), false);
  assert.equal(materialise('HEAD', tree, slow), ours);
  assert.ok(fs.existsSync(path.join(manifold, 'package.json')), 'made again, its links leading to this checkout');
});

test('copies and installs unused for a day are removed, without following their links; --clean removes every one', (t) => {
  const tmp = scratchTmp(t);
  const day = 24 * 3600 * 1000;
  // a checkout's own dependencies, which a copy links to: never touched by a clean-up
  const checkout = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-dd-checkout-'));
  t.after(() => fs.rmSync(checkout, { recursive: true, force: true }));
  fs.mkdirSync(path.join(checkout, 'node_modules', 'dep'), { recursive: true });
  fs.writeFileSync(path.join(checkout, 'node_modules', 'dep', 'index.js'), 'kept');
  const copy = (name, ageDays) => {
    const dir = path.join(tmp, name);
    fs.mkdirSync(path.join(dir, 'node_modules', '@rulecad'), { recursive: true });
    fs.symlinkSync(path.join(checkout, 'node_modules', 'dep'), path.join(dir, 'node_modules', 'dep'), 'junction');
    fs.writeFileSync(path.join(dir, '.complete'), 'HEAD');
    const when = new Date(Date.now() - ageDays * day);
    fs.utimesSync(path.join(dir, '.complete'), when, when);
    return dir;
  };
  const old = copy('0123456789abcdef', 2);
  const oldDeps = copy(`deps-${'b'.repeat(16)}`, 3);
  const young = copy('fedcba9876543210', 0.5);
  fs.mkdirSync(path.join(tmp, 'someone-elses'));
  const removed = cleanCopies();
  assert.deepEqual(removed.sort(), [old, oldDeps].sort());
  assert.ok(fs.existsSync(young), 'a copy used within the day is kept');
  assert.ok(fs.existsSync(path.join(tmp, 'someone-elses')), 'what is not the script’s own is left');
  assert.equal(fs.readFileSync(path.join(checkout, 'node_modules', 'dep', 'index.js'), 'utf8'), 'kept');
  assert.deepEqual(cleanCopies({ olderThan: 0 }), [young]);
  assert.equal(fs.readFileSync(path.join(checkout, 'node_modules', 'dep', 'index.js'), 'utf8'), 'kept');
});
