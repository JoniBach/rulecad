// Two workspaces the tests make (workspace(), helpers.mjs) keep nothing in common: each has a folder of its own, and
// what cad keeps for one, its builds and the rest of .cache/, goes in that folder and is never read for the other.
// Tests run side by side, so a folder shared between two would let one test read the parts of another's design. The
// torque test of a washer over a printed thread failed once on main with three findings at once, as if it had
// (fasten-printed-thread-torque.test.mjs, issue #654). It could not be made to fail again, so this holds what was
// suspected: that no two workspaces share anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, fastened } from './helpers.mjs';

/** Every file under a folder, its path from there and what it holds, links not followed. */
const filesIn = (dir) =>
  Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => {
        const file = path.join(e.parentPath, e.name);
        return [path.relative(dir, file), fs.readFileSync(file, 'utf8')];
      }),
  );

test('two workspaces a test makes never share a folder or a cache, and each is checked on its own designs', () => {
  const one = workspace(),
    two = workspace();
  try {
    assert.notEqual(fs.realpathSync(one.ws), fs.realpathSync(two.ws));
    const cacheOf = (w) => path.join(w.ws, '.cache');
    const a = fastened(one.ws),
      b = fastened(two.ws);
    a.write({ fasten: { washer: true } });
    // (the same objects by the same names, the second's bracket moved off the base's holes: read from the first's
    // cache it would pass, and the first read from the second's would fail)
    b.write({ fasten: { washer: true }, bracket: { shift: 3 } });

    assert.deepEqual(a.check().fails, []);
    assert.ok(!fs.existsSync(cacheOf(two)), "the first's check keeps nothing in the second's folder");
    const kept = filesIn(cacheOf(one));
    assert.ok(Object.keys(kept).length, "the first's builds are kept in its own folder");

    assert.deepEqual(b.check().fails, ['fasten.holes']);
    assert.ok(Object.keys(filesIn(cacheOf(two))).length, "the second's builds are kept in its own folder");
    for (const w of [one, two])
      assert.equal(
        fs.realpathSync(cacheOf(w)),
        path.join(fs.realpathSync(w.ws), '.cache'),
        'a cache is a folder of its workspace, not a link to one elsewhere',
      );
    assert.deepEqual(filesIn(cacheOf(one)), kept, "the second's check leaves the first's cache as it was");
    assert.deepEqual(a.check().fails, [], 'and the first is checked on its own designs still');
  } finally {
    one.done();
    two.done();
  }
});
