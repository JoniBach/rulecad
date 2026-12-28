// A belt's, a rod's or a wheel's rule set is found by one function, setOf in part-set.mjs (issue #886). belts.mjs,
// rods.mjs and wheels.mjs each had a near-copy, so a change to how a set is found or refused had to be made three times.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load, SETS } from '../catalogue.mjs';

await load(['rod', 'linear_bearing', 'wheel', 'belt']);
const { setOf, ownSet, known } = await import('../part-set.mjs').catch(() => ({}));

test('one module of frames defines setOf', () => {
  const dir = new URL('../', import.meta.url),
    holds = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.mjs'))
      .filter((f) => /\b(?:function|const|let) setOf\b/.test(fs.readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(holds, ['part-set.mjs']);
});

test('a set is taken from given.sets, then given.load, then the kit, and one of your own is told apart', () => {
  const own = { ...SETS['rod-8'], name: 'rod-8' },
    given = { sets: { 'rod-8': own } };
  assert.equal(setOf('t', 'rod', 'ROD-8'), SETS['rod-8'], "the kit's, in any case");
  assert.equal(ownSet(SETS['rod-8']), false);
  assert.equal(setOf('t', 'rod', 'rod-8', { given }), own);
  assert.equal(setOf('t', 'rod', 'rod-8', { given: { load: (n) => given.sets[n] } }), own);
  assert.equal(ownSet(own), true);
  assert.equal(setOf('t', 'wheel', SETS['v-wheel-mini'], { objects: true }), SETS['v-wheel-mini'], 'the set itself');
});

test('a set of another part is refused by name, saying what the call takes', () => {
  const refused = (run, words, field) =>
    assert.throws(run, (e) => {
      assert.equal(e.code, 'frames.input');
      assert.equal(e.field, field);
      assert.match(e.message, words);
      return true;
    });
  refused(() => setOf('t', 'belt', 'rod-8'), /^t: belt is a belt's rule set, one of [^(]*\d \(got "rod-8"\)$/, 'belt');
  refused(
    () => setOf('t', 'linear_bearing', 'rod-8', { key: 'bearing', given: {} }),
    /bearing is a linear bearing's rule set, one of lm8luu, lm8uu, or a rule set of your own/,
    'bearing',
  );
  refused(() => setOf('t', 'wheel', undefined, { objects: true }), /wheel's rule set or its name: v-wheel-mini/, 'set');
  assert.deepEqual(known('wheel'), ['v-wheel-mini', 'v-wheel-solid']);
});
