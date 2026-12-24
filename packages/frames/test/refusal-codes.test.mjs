// Refusals carry a code (issue #482): every error @rulecad/frames throws from what it exports has a `code` its README
// lists (frames' own, or the @rulecad/fixings or @rulecad/fea code of a refusal one of those found and frames passed
// on), with the field refused, so a program branches on the code and never on the words. One refusal of each of
// frames' codes is pinned here; a refusal passed on from a function frames called keeps its code and the words it
// always had; then every exported function is handed wrong inputs (nothing, null, a name for an object, an object for
// a name, a number below 0, options of null) and whatever it throws must carry a listed code, never a raw TypeError.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as frames from '../frames.mjs';
import { signedArea } from '@rulecad/fea/geom';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

const README = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const FIXINGS = fs.readFileSync(new URL('../../fixings/README.md', import.meta.url), 'utf8');
const listed = (text, pkg) =>
  new Set([...text.matchAll(new RegExp(`^\\| \`(${pkg}\\.[a-z-]+)\` \\|`, 'gm'))].map((m) => m[1]));
const OWN = listed(README, 'frames'),
  // (fixings' codes, and the load step's, rules.not-loaded and rules.unknown, listed in fixings' README: issue #509)
  PASSED = new Set([...listed(FIXINGS, 'fixings'), ...listed(FIXINGS, 'rules')]);
// a refusal @rulecad/fea found (a frame's or a grid's) carries fea's code, listed in fea's README
const known = (code) => OWN.has(code) || PASSED.has(code) || /^fea\./.test(code ?? '');

const caught = (f) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  assert.fail('expected a refusal');
};

test("the README lists frames' codes, each once", () => {
  assert.deepEqual(
    [...OWN].sort(),
    ['frames.fault', 'frames.fit', 'frames.grid', 'frames.input', 'frames.kind', 'frames.name', 'frames.rule'].sort(),
  );
});

test('one refusal of each code, with the field refused, the value got and the words as they were', () => {
  const box = (outside) => frames.frameModel('box', { outside, profile: '2020-misumi-hfs5' });
  const cases = [
    [() => frames.beamModel('2020-misumi-hfs5', { length: -1 }), 'frames.input', 'length', -1, /^beamModel: length is/],
    [() => frames.profileModel('nonsense'), 'frames.name', 'name', 'nonsense', /^profileModel: no profile "nonsense"/],
    [() => frames.hinge({ kind: 'beam' }), 'frames.kind', 'model', { kind: 'beam' }, /^hinge: give a hinge's model/],
    [
      () => frames.profileModel('2020-misumi-hfs5', { nonsense_figure: 3 }),
      'frames.rule',
      'rules',
      undefined,
      /has no figure "nonsense_figure"/,
    ],
    [() => box([30, 30, 30]), 'frames.fit', 'sizes', undefined, /leaves no room inside/],
    [
      () =>
        frames.fittingFE({
          key: 'refusal-codes',
          box: { lo: [0, 0, 0], hi: [1, 1, 1] },
          inside: () => true,
          held: () => false,
          loaded: () => false,
          near: () => false,
          force: [0, 0, 1],
          thin: 1,
          E: 1000,
          nu: 0.3,
        }),
      'frames.grid',
      'sizes',
      undefined,
      /^fittingFE: the grid of .* found nothing loaded/,
    ],
  ];
  for (const [f, code, field, got, words] of cases) {
    const e = caught(f);
    assert.ok(e instanceof Error);
    assert.equal(e.code, code, e.message);
    assert.equal(e.field, field, e.message);
    assert.deepEqual(e.got, got, e.message);
    assert.match(e.message, words);
  }
  // frames.fault is the generator's own fault (a beam's end that meets no upright), which no input reaches
  assert.deepEqual(new Set([...cases.map((c) => c[1]), 'frames.fault']), OWN, 'every listed code is pinned here');
});

test('a refusal passed on keeps its code and field, and its words read as they always did', () => {
  // a profile read for a fitting: profileModel's refusal, under bracketModel's name
  const p = caught(() => frames.bracketModel('nonsense'));
  assert.equal(p.code, 'frames.name');
  assert.match(p.message, /^bracketModel: no profile "nonsense"\. There are: /);
  // a beam's operation refused by the anchor it reads, under beamModel's name
  const a = caught(() => frames.beamModel('2020-misumi-hfs5', { length: 100, ops: [{ op: 'drill', at: 'top@500' }] }));
  assert.equal(a.code, 'frames.fit');
  assert.match(a.message, /^beamModel: "top@500" is past the end of /);
  // a thread @rulecad/fixings cannot read, chosen for a join's screw: fixings' code
  const pair = (screw) =>
    frames.joinModel('bracket', {
      a: { beam: frames.beamModel('2020-misumi-hfs5', { length: 200 }), at: 'a' },
      b: { beam: frames.beamModel('2020-misumi-hfs5', { length: 200 }), at: 'top@100' },
      screw,
    });
  const s = caught(() => pair('Q9 button'));
  assert.ok(known(s.code), `${s.code}: ${s.message}`);
});

// What is wrong with each argument in turn
const WRONG = [
  [],
  [null],
  [{}],
  ['nonsense'],
  [-1],
  [NaN],
  [[]],
  [true],
  ['2020-misumi-hfs5', null],
  ['2020-misumi-hfs5', 'nonsense'],
  ['2020-misumi-hfs5', { nonsense: 1 }],
  ['2020-misumi-hfs5', { given: null, printer: 'nonsense', material: 'nonsense' }],
  ['2020-misumi-hfs5', -1],
  [null, null],
  [{}, {}],
  ['rail-mgn12', { given: null }],
];

test('everything frames exports refuses wrong input with a listed code, null included, never a raw TypeError', async () => {
  const uncoded = [];
  let refusals = 0;
  for (const [name, f] of Object.entries(frames)) {
    // (signedArea is @rulecad/fea/geom's, passed on as it is: fea's own README says what it takes)
    if (typeof f !== 'function' || f === signedArea) continue;
    for (const args of WRONG)
      try {
        // (the load step is async, issue #509: its refusal comes as the promise's)
        await f(...args);
      } catch (e) {
        refusals++;
        if (!known(e?.code)) uncoded.push(`${name}(${args.map((a) => JSON.stringify(a)).join(', ')}): ${e}`);
      }
  }
  assert.ok(refusals > 1000, `the wrong inputs are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});

test('options of null in third place are refused by name, and a null workspace is read as none', () => {
  // (the fuzz above hands null as the second argument; these take their options third, after a model and an operation)
  const b = frames.beamModel('2020-misumi-hfs5', {
    length: 300,
    ops: [
      { op: 'drill', at: 'top@100', thread: 'M5' },
      { op: 'tap', at: 'a' },
    ],
  });
  const rail = frames.railModel('rail-mgn12', { length: 200 });
  for (const [name, f] of [
    ['lengthStopModel', () => frames.lengthStopModel('2020-misumi-hfs5', 200, null)],
    ['squareCornerModel', () => frames.squareCornerModel({ beam: b, end: 'a' }, { beam: b, end: 'b' }, null)],
    ['drillGuideModel', () => frames.drillGuideModel(b, 0, null)],
    ['tapGuideModel', () => frames.tapGuideModel(b, 1, null)],
    ['guideFit', () => frames.guideFit(rail, '2020-misumi-hfs5', null)],
    ['railTerms', () => frames.railTerms(rail, '2020-misumi-hfs5', null)],
  ]) {
    const e = caught(f);
    assert.deepEqual([e.code, e.field, e.got], ['frames.input', 'options', null], `${name}: ${e.message}`);
    assert.match(e.message, new RegExp(`^${name}: options are \\{`));
  }
  // the workspace's figures given as null are none, as slotNutModel has always read them
  assert.equal(frames.profileModel('2020-misumi-hfs5', {}, null).name, frames.profileModel('2020-misumi-hfs5').name);
  assert.equal(frames.slotModel('slot-6-8020', {}, null).name, 'slot-6-8020');
});

test('a right first argument with options of null or of the wrong kind is refused with a listed code', async () => {
  // (the fuzz above leads with a name, which the functions that take a model refuse before reading their options:
  // beamSheet, boughtFitting, printedSection, section and profileFindings read into options of null, and slotNut drew
  // a beam's model as a nut)
  const models = [
    frames.beamModel('2020-misumi-hfs5', { length: 300 }),
    frames.railModel('rail-mgn12', { length: 200 }),
    frames.profileModel('2020-misumi-hfs5'),
    frames.slotNutModel('slot-nut-6-misumi-m5-slide-in'),
    frames.boughtFittingModel('fitting-motedis-bracket-20-b6', {}),
  ];
  const uncoded = [];
  for (const [name, f] of Object.entries(frames)) {
    if (typeof f !== 'function' || f === signedArea) continue;
    for (const m of models)
      for (const o of [null, 'nonsense', -1, []])
        try {
          await f(m, o); // (the load step is async: its refusal comes as the promise's)
        } catch (e) {
          if (!known(e?.code)) uncoded.push(`${name}(<${m.kind ?? m.name}>, ${JSON.stringify(o)}): ${e}`);
        }
  }
  assert.deepEqual(uncoded, []);
});
