// Refusals carry a code (issue #482): every error @rulecad/fixings throws from what it exports has a `code`, one of
// those its README lists, with the field refused, so a program branches on the code and never on the words. One
// refusal of each code is pinned here; then every exported function is handed inputs that are wrong (nothing, null, a
// name for an object, an object for a name, a number below 0) and whatever it throws must carry a listed code: a raw
// TypeError from reading into null (snapPin, snapSocket and snapPinModel, re-exported by @rulecad/flexures, threw
// one) fails it. The words stay as they were, so the tests that read them still hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as fixings from '../fixings.mjs';
import { refuse, reason, passOn, materialClass, ruleCatalogue } from '../util.mjs';
import { load as loadFixings } from '@rulecad/fixings';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

const README = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
// the codes the README's table lists, `fixings.<what>` at the start of a row
// (fixings' own codes, and the load step's, rules.not-loaded, rules.unknown and rules.damaged: issues #509, #1002)
const LISTED = new Set([...README.matchAll(/^\| `((?:fixings|rules)\.[a-z-]+)` \|/gm)].map((m) => m[1]));

const caught = (f) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  assert.fail('expected a refusal');
};

test('the README lists the codes, each once', () => {
  assert.deepEqual(
    [...LISTED].sort(),
    [
      'fixings.fit',
      'fixings.input',
      'fixings.kind',
      'fixings.name',
      'fixings.pull',
      'fixings.rule',
      'rules.damaged',
      'rules.not-loaded',
      'rules.unknown',
    ].sort(),
  );
});

test('one refusal of each code, with the field refused, the value got and the words as they were', () => {
  const cases = [
    [() => fixings.holeModel('M3', { printed: 'yes' }), 'fixings.input', 'printed', 'yes', /^hole: printed is true/],
    [() => fixings.fixingModel('M7'), 'fixings.name', 'name', 'M7', /^fixingModel: no thread "M7"/],
    [() => fixings.screwModel('M3 hex nut'), 'fixings.kind', 'input', undefined, /is a nut, not a screw/],
    [() => fixings.counterboreModel('K30'), 'fixings.rule', 'rules', undefined, /has no clearance in its rule set/],
    [() => fixings.nutPocketModel('M4', { thickness: 3 }), 'fixings.fit', 'sizes', undefined, /deeper than/],
    [() => fixings.magnetModel('disc magnet 7x3'), 'fixings.pull', 'pull', undefined, /no seller's pull/],
  ];
  for (const [f, code, field, got, words] of cases) {
    const e = caught(f);
    assert.ok(e instanceof Error);
    assert.equal(e.code, code, e.message);
    assert.equal(e.field, field, e.message);
    assert.deepEqual(e.got, got, e.message);
    assert.match(e.message, words);
  }
  // (the load step's codes are pinned in test/lazy-rules.test.mjs, where nothing is loaded up front)
  assert.deepEqual(
    new Set(cases.map((c) => c[1])),
    new Set([...LISTED].filter((c) => !c.startsWith('rules.'))),
    'every listed code is pinned here',
  );
});

test('a rule set whose module holds another set, or none, is refused with rules.damaged: the install is broken', async () => {
  // (a stand-in for a damaged @rulecad/rules: m3's module holds m4, m5's holds nothing)
  const index = {
    m3: { part: 'thread', load: async () => ({ default: { name: 'm4', rules: {} } }) },
    m5: { part: 'thread', load: async () => ({ default: undefined }) },
  };
  const { load } = ruleCatalogue({ pkg: 'fixings', index: /** @type {any} */ (index) });
  for (const [name, holds] of [
    ['m3', 'm4'],
    ['m5', 'no rule set'],
  ])
    await assert.rejects(load(name), (e) => {
      assert.deepEqual([e.code, e.field, e.got], ['rules.damaged', 'name', name], e.message);
      assert.equal(
        e.message,
        `@rulecad/fixings: the module for the rule set ${name} holds ${holds}: reinstall @rulecad/rules`,
      );
      return true;
    });
});

// What is wrong with each argument in turn: nothing, null, a name where an object goes and the other way round, a
// number below 0, an empty list, an object with a key nothing takes
const WRONG = [
  [],
  [null],
  [{}],
  ['nonsense'],
  [-1],
  [NaN],
  [[]],
  [true],
  ['M3', null],
  ['M3', 'nonsense'],
  ['M3', { nonsense: 1 }],
  ['M3', -1],
  [null, null],
  [{}, {}],
  ['M3x12 cap', { material: 'nonsense', printer: 'nonsense' }],
  ['disc magnet 8x3', null],
];

test('everything fixings exports refuses wrong input with a listed code, null included, never a raw TypeError', async () => {
  const uncoded = [];
  let refusals = 0;
  for (const [name, f] of Object.entries(fixings)) {
    if (typeof f !== 'function') continue;
    for (const args of WRONG)
      try {
        // (the load step is async, issue #509: its refusal comes as the promise's)
        await f(...args);
      } catch (e) {
        refusals++;
        if (!LISTED.has(e?.code)) uncoded.push(`${name}(${args.map((a) => JSON.stringify(a)).join(', ')}): ${e}`);
      }
  }
  assert.ok(refusals > 300, `the wrong inputs are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});

test('the snap pin functions refuse null and a name by name, before reading into them', () => {
  for (const f of ['snapPin', 'snapSocket', 'snapPinModel'])
    for (const p of [null, undefined, 'M3']) {
      const e = caught(() => fixings[f](p, { E: 3500 }));
      assert.equal(e.code, 'fixings.input', `${f}(${p})`);
      assert.equal(e.field, 'sizes');
      assert.match(e.message, new RegExp(`^${f}: give the sizes as an object`));
    }
  // a pin's sizes are checked before it is drawn, as snapPinModel checks them
  assert.equal(caught(() => fixings.snapPin({ diameter: -3, length: 6 })).field, 'diameter');
  assert.equal(caught(() => fixings.snapSocket({ diameter: 3 })).field, 'depth');
});

test("reason takes off the refusing function's name, only the one asked for where names are given", () => {
  const e = new Error('hole: depth is a number above 0, in mm (got -2)');
  assert.equal(reason(e), 'depth is a number above 0, in mm (got -2)');
  assert.equal(reason(e, 'hole', 'counterbore'), 'depth is a number above 0, in mm (got -2)');
  assert.equal(reason(e, 'counterbore'), e.message, 'another name is left on');
  assert.equal(reason(new Error('M3 x 12: no such screw')), 'M3 x 12: no such screw', 'words before it, not a name');
  assert.equal(reason(new Error('no colon here')), 'no colon here');
});

test("passOn refuses again in the caller's words with the first refusal's code, field and value; a fault is thrown on", () => {
  const first = caught(() => refuse('fixings.input', 'hole: depth is above 0 (got -2)', { field: 'depth', got: -2 }));
  const again = caught(() => passOn(first, `beamModel: ${reason(first, 'hole')}`));
  assert.equal(again.message, 'beamModel: depth is above 0 (got -2)');
  assert.deepEqual([again.code, again.field, again.got, again.cause], ['fixings.input', 'depth', -2, first]);
  const fault = new TypeError('x is undefined');
  assert.equal(
    caught(() => passOn(fault, 'beamModel: x is undefined')),
    fault,
    'an error with no code is no refusal: as it was',
  );
});

test('a material with no rule set is refused with fixings.name, and the class added to its words keeps the code', () => {
  // (a name read as no set, and with no other name to try: its words gain the classes; any other refusal is as it was)
  const e = caught(() => fixings.engagement('M3', { material: 'unobtanium', depth: 6 }));
  assert.equal(e.code, 'fixings.name');
  const c = caught(() => materialClass('seating', 'unobtanium'));
  assert.deepEqual([c.code, c.field], ['fixings.name', 'name']);
  assert.match(c.message, /^seating: no material "unobtanium"\. .*Or give its class, if it is none of these: plastic/);
  // a rule set with a figure written wrongly is still refused as it was, not as a name
  const bad = { name: 'mine', rules: { strength: { value: -1 }, modulus: { value: 2000 } } };
  assert.notEqual(caught(() => materialClass('seating', bad)).code, 'fixings.name');
});
