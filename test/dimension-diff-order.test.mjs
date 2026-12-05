// The dimension diff's run (scripts/dimension-diff.mjs startDiff): the commit under test is measured first, the
// quick objects of both commits before the slow ones, and the summary is written afresh as each object is compared, so
// a run stopped part-way (a CI step past its time) still leaves the rows it compared and says how many of how many
// it compared. These use a fake builder: nothing is built.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startDiff, cheapestFirst, readTimes } from '../scripts/dimension-diff.mjs';

// Four objects in one workspace: a and b changed (their keys differ between the commits), c the same at both, d slow
const objectsAt = (rev) =>
  ['a', 'b', 'c', 'd'].map((n) => ({
    id: `w/p/${n}`,
    ws: 'w',
    project: 'p',
    name: n,
    kind: 'object',
    key: n === 'c' ? 'c-same' : `${n}-${rev}`,
  }));
const measures = (volume) => ({ values: {}, parts: { body: { volume, size: [1, 1, 1] } } });
// What each commit's objects measure: b grows at the new commit
const VOLUME = { base: { a: 10, b: 20, d: 40 }, head: { a: 10, b: 25, d: 40 } };

// A fake builder: tells each object asked for (by name, in ids) its measures, in turn; calls[] records the order.
// `hang` names an object whose build never ends (the run is stopped while it builds).
const fakeBuilder = ({ calls, hang, reached }) => {
  return async (rev, { ids, each }) => {
    for (const o of objectsAt(rev).filter((x) => ids.has(x.id))) {
      calls.push(`${rev} ${o.name}`);
      if (o.name === hang) {
        reached();
        await new Promise(() => {}); // (never ends)
      }
      each(o, measures(VOLUME[rev][o.name]));
    }
    return { built: ids.size };
  };
};

const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-dd-order-'));

test('the commit under test is measured first, and the quick objects of both before the slow ones', async () => {
  const dir = scratch(),
    calls = [];
  try {
    fs.writeFileSync(path.join(dir, 'times.json'), JSON.stringify({ 'w/p/d': 120000, 'w/p/a': 50, 'w/p/b': 80 }));
    const t = await startDiff('base', 'head', {
      cache: dir,
      objectsAt,
      measureAt: fakeBuilder({ calls }),
    }).finished;
    assert.deepEqual(calls, ['head a', 'head b', 'base a', 'base b', 'head d', 'base d']);
    assert.equal(t.state, 'finished');
    assert.equal(t.compared, 4);
    assert.equal(t.total, 4);
    assert.equal(t.unchanged, 1, 'c is the same files at both: never built');
    assert.deepEqual(
      t.rows.map((r) => [r.object, r.what, r.from, r.to]),
      [['w/p/b', 'part body volume (mm³)', '20', '25']],
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a run stopped part-way still writes the rows it compared and the N of M line, and lists what it did not measure', async () => {
  const dir = scratch(),
    calls = [],
    out = path.join(dir, 'summary.md'),
    status = path.join(dir, 'status.json');
  try {
    let reached;
    const there = new Promise((ok) => (reached = ok));
    // b is compared (both commits measured), then the base's d hangs: the run is stopped there
    fs.writeFileSync(path.join(dir, 'times.json'), JSON.stringify({ 'w/p/d': 120000 }));
    const job = startDiff('base', 'head', {
      cache: dir,
      objectsAt,
      measureAt: fakeBuilder({ calls, hang: 'd', reached }),
      out,
      status,
    });
    await there;
    // while it runs, the summary already holds what is compared, and says it is not finished
    const running = fs.readFileSync(out, 'utf8');
    assert.match(running.split('\n')[0], /^Dimension diff, base to head: 3 of 4 objects compared so far/);
    assert.match(running, /\| w\/p\/b \| part body volume \(mm³\) \| 20 \| 25 \|/);
    const t = job.stop();
    assert.equal(t.state, 'stopped');
    const md = fs.readFileSync(out, 'utf8');
    assert.equal(
      md.split('\n')[0],
      'Dimension diff, base to head: 3 of 4 objects compared (the run was stopped before it finished).',
    );
    assert.match(md, /\| w\/p\/b \| part body volume \(mm³\) \| 20 \| 25 \|/, 'the row compared before the stop');
    assert.match(md, /Not compared \(1\)/);
    assert.match(md, /- w\/p\/d: the run was stopped first/);
    const s = JSON.parse(fs.readFileSync(status, 'utf8'));
    assert.deepEqual(
      [s.state, s.compared, s.total, s.rows, s.unfinished],
      ['stopped', 3, 4, 1, 1],
      'the status file says the same',
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('objects left out with --skip are listed as not measured, but do not make the run unfinished; a run told nothing changed in them still knows them', async () => {
  const dir = scratch(),
    calls = [];
  try {
    const t = await startDiff('base', 'head', {
      cache: dir,
      objectsAt,
      measureAt: fakeBuilder({ calls }),
      skip: ['w/p/d', 'w/p/c'],
    }).finished;
    assert.ok(!calls.some((c) => c.endsWith(' d')), 'd is never built');
    assert.equal(t.compared, 3, 'c is the same files at both, so it is compared though skipped');
    assert.deepEqual(t.notMeasured, [{ id: 'w/p/d', why: 'left out of this run (--skip)' }]);
    assert.equal(t.unfinished, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('an object stopped for its memory is not measured, and makes the run unfinished', async () => {
  const dir = scratch();
  try {
    const t = await startDiff('base', 'head', {
      cache: dir,
      objectsAt,
      measureAt: async (rev, { ids, each }) => {
        for (const o of objectsAt(rev).filter((x) => ids.has(x.id)))
          each(
            o,
            o.name === 'd' && rev === 'head'
              ? { error: 'not measured: its build passed 8192 MB', memory: 8192 }
              : measures(VOLUME[rev][o.name]),
          );
      },
    }).finished;
    assert.equal(t.compared, 3);
    assert.deepEqual(t.notMeasured, [{ id: 'w/p/d', why: 'not measured: its build passed 8192 MB' }]);
    assert.equal(t.unfinished, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cheapest first: by the times kept, a workspace kept together within each band, unknown counted as quick', () => {
  const o = (id, ws) => ({ id, ws });
  const list = [o('slow', 'x'), o('new', 'y'), o('mid', 'x'), o('quick-y', 'y'), o('quick-x', 'x')];
  const times = { slow: 400000, mid: 30000, 'quick-y': 5, 'quick-x': 2000 };
  assert.deepEqual(
    cheapestFirst(list, times).map((x) => x.id),
    ['quick-x', 'new', 'quick-y', 'mid', 'slow'],
  );
  const dir = scratch();
  try {
    assert.deepEqual(readTimes(dir), {}, 'no times kept: none');
    fs.writeFileSync(path.join(dir, 'times.json'), '[1, 2]');
    assert.deepEqual(readTimes(dir), {}, 'a file of the wrong shape: none');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
