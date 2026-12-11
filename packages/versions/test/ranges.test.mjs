// compare() and tweak ranges and rule sets (issue #425). A part made at any value in an interface variable's tweak
// range may be on a shelf somewhere: a range that loses values can leave one with nothing to fit, so it is major, and
// one that only gains values is minor. A range that is not interface is only print settings, a patch. A rule set
// dropped from uses, or added to it, is a change the release says, with the set's name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '../versions.mjs';
import { resolve } from '@rulecad/variables';

const snap = (object, sets = {}) => ({ object, entries: resolve(object, { sets }).entries, js: 'x' });
const slot = (tweak, more = {}) => ({ value: 4.2, unit: 'mm', interface: true, tweak, ...more });
const run = (a, b, sets) => compare(snap(a, sets?.[0]), snap(b, sets?.[1]));

test('an interface tweak range that loses values is major, and says what can no longer be set', () => {
  const r = run({ variables: { slot: slot({ min: 3, max: 6 }) } }, { variables: { slot: slot({ min: 4, max: 5 }) } });
  assert.equal(r.kind, 'major');
  assert.equal(r.reasons.length, 1);
  assert.match(r.reasons[0].text, /slot/);
  assert.match(r.reasons[0].text, /4 to 5/);
  assert.match(r.reasons[0].text, /3 to 6/);
  // one end moved in is enough, and so is a range that moves along (3 to 6 becomes 4 to 7)
  assert.equal(
    run({ variables: { slot: slot({ min: 3, max: 6 }) } }, { variables: { slot: slot({ min: 3, max: 5.5 }) } }).kind,
    'major',
  );
  assert.equal(
    run({ variables: { slot: slot({ min: 3, max: 6 }) } }, { variables: { slot: slot({ min: 4, max: 7 }) } }).kind,
    'major',
  );
});

test('an interface tweak range that only gains values is minor', () => {
  const r = run({ variables: { slot: slot({ min: 4, max: 5 }) } }, { variables: { slot: slot({ min: 3, max: 6 }) } });
  assert.equal(r.kind, 'minor');
  assert.equal(r.reasons.length, 1);
  assert.match(r.reasons[0].text, /slot/);
  assert.match(r.reasons[0].text, /3 to 6/);
  assert.equal(
    run({ variables: { slot: slot({ min: 4, max: 5 }) } }, { variables: { slot: slot({ min: 4, max: 5.5 }) } }).kind,
    'minor',
  );
});

test('a tweak range that is not interface is a patch, narrowed or widened', () => {
  const chamfer = (tweak) => ({ value: 0.4, unit: 'mm', tweak });
  for (const [a, b] of [
    [
      { min: 0, max: 1 },
      { min: 0.2, max: 0.8 },
    ],
    [
      { min: 0.2, max: 0.8 },
      { min: 0, max: 1 },
    ],
  ]) {
    const r = run({ variables: { chamfer: chamfer(a) } }, { variables: { chamfer: chamfer(b) } });
    assert.equal(r.kind, 'patch');
    assert.match(r.reasons[0].text, /chamfer/);
  }
  // a variable only now made interface: its range has promised nothing yet (being made interface is the minor change)
  const r = run(
    { variables: { slot: { value: 4.2, tweak: { min: 3, max: 6 } } } },
    { variables: { slot: slot({ min: 4, max: 5 }) } },
  );
  assert.deepEqual(
    r.reasons.map((x) => x.kind),
    ['minor', 'patch'],
  );
});

const mx = { mx: { name: 'mx', rules: { slot: { value: 4.1, unit: 'mm' } } } };
const wall = { wall: { value: 1.2, unit: 'mm' } };

test('a rule set dropped from uses is a patch, and the reason names it', () => {
  const r = run({ uses: ['mx'], variables: wall }, { variables: wall }, [mx, {}]);
  assert.equal(r.kind, 'patch');
  assert.equal(r.reasons.length, 1);
  assert.equal(r.reasons[0].kind, 'patch');
  assert.match(r.reasons[0].text, /\bmx\b/);
});

test('a rule set added to uses is minor, and the reason names it', () => {
  const r = run({ variables: wall }, { uses: ['mx'], variables: wall }, [{}, mx]);
  assert.equal(r.kind, 'minor');
  assert.equal(r.reasons.length, 1);
  assert.equal(r.reasons[0].kind, 'minor');
  assert.match(r.reasons[0].text, /\bmx\b/);
});

test('the same rule sets in uses, in another order or not, are no change', () => {
  const sets = { ...mx, x1c: { name: 'x1c', rules: { layer: { value: 0.2, unit: 'mm' } } } };
  assert.equal(run({ uses: ['mx'], variables: wall }, { uses: ['mx'], variables: wall }, [mx, mx]).kind, null);
  assert.equal(
    run({ uses: ['mx', 'x1c'], variables: wall }, { uses: ['x1c', 'mx'], variables: wall }, [sets, sets]).kind,
    null,
  );
});

test('range ends are compared as numbers, and an end that is not a number counts as lost', () => {
  // resolve() now refuses a range end that is not a plain number (issue #756), but compare() still gets snapshots from
  // older files: give it the entries of the same design without its ranges, so only its own comparing is tried
  const bare = (object) => ({
    object,
    entries: resolve({ variables: { slot: { value: 4.2, unit: 'mm' } } }).entries,
    js: 'x',
  });
  const t = (min, max) => ({ variables: { slot: slot({ min, max }) } });
  const cmp = (a, b) => compare(bare(a), bare(b));
  // as text, "10" sorts before "4": widening 4 to 10 into 3 to 12 must still be minor, and 3 to 12 into 4 to 10 major
  assert.equal(cmp(t('4', '10'), t('3', '12')).kind, 'minor');
  assert.equal(cmp(t('3', '12'), t('4', '10')).kind, 'major');
  // an expression the compare cannot work out: it cannot be shown to keep every value, so it is major
  assert.equal(cmp(t(3, 6), t(3, 'x1c.layer')).kind, 'major');
});
