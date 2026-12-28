// One fastening of a build step in words (issue #589): fastenerText, in build-text.mjs, is the one function `cad order`
// and the model page's build page both write with. These are the sentences cad's own copy gave on the day the two
// were made one (December 2026), a kind of tightening each, so that moving the function changed nobody's words.
// (test/fastener-text.test.mjs, across the packages, holds cad and the page to this function.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fastenerText } from '@rulecad/model-link';

const SAID = [
  {
    kind: 'a printed bolt, turned by hand',
    f: {
      fit: 'plate to rail',
      fastener: 'M6 printed bolt 17',
      count: 4,
      tighten: { torque: 0.2, given: true, hand: true },
    },
    text: 'plate to rail (4 × M6 printed bolt 17), to 0.2 N m and no further (a printed bolt, turned by hand, not tightened)',
  },
  {
    kind: 'a torque the design gives',
    f: {
      fit: 'lid to box',
      fastener: 'M3 cap 12',
      count: 2,
      key: '2.5 mm hex key',
      tighten: { torque: 0.6, given: true },
    },
    text: 'lid to box (2 × M3 cap 12) with a 2.5 mm hex key, to 0.6 N m',
  },
  {
    kind: "what the joint's load leaves",
    f: {
      fit: 'arm to hub',
      fastener: 'M4 cap 16',
      count: 1,
      key: '3 mm hex key',
      tighten: { torque: 1.1, given: false, load: true },
    },
    text: "arm to hub (1 × M4 cap 16) with a 3 mm hex key, to 1.1 N m (what the joint's load leaves the thread)",
  },
  {
    kind: 'a screw its thread limits',
    f: {
      fit: 'foot to leg',
      fastener: 'M3 cap 8',
      count: 3,
      key: '2.5 mm hex key',
      tighten: { torque: 0.35, given: false, thread: true },
    },
    text: 'foot to leg (3 × M3 cap 8) with a 2.5 mm hex key, to 0.35 N m at most (half what the thread strips at)',
  },
  {
    kind: 'a screw its seat limits',
    f: {
      fit: 'bracket to beam',
      fastener: 'M5 button 10',
      count: 2,
      key: '8 mm spanner',
      tighten: { torque: 2.4, given: false },
    },
    text: 'bracket to beam (2 × M5 button 10) with an 8 mm spanner, to 2.4 N m at most (half what the seat takes)',
  },
  { kind: 'a fit with no screws', f: { fit: 'shaft in bore' }, text: 'shaft in bore' },
  { kind: 'screws with no count or key', f: { fit: 'cap on', fastener: 'M3 nut' }, text: 'cap on (M3 nut)' },
];

for (const { kind, f, text } of SAID)
  test(`a fastening in words: ${kind}`, () => {
    assert.equal(fastenerText(f), text);
  });

test('a printed bolt is said first: its torque is a limit for the hand, whatever else its tightening says', () => {
  const said = fastenerText({ fit: 'a to b', tighten: { torque: 0.2, hand: true, given: true, thread: true } });
  assert.equal(said, 'a to b, to 0.2 N m and no further (a printed bolt, turned by hand, not tightened)');
});
