// Holes drilled into a beam from two faces, checked where they meet inside it (issue #588). Holes on one face were
// compared by their edges on that face; a hole down from the top and one in from the front at the same distance were
// never compared, so two that ran into each other inside the beam passed. Each pair is now taken as the cylinders it
// cuts, each to its own depth, and fails as beam.op where they share space in the section's metal, unless both say
// they are meant to cross.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beamModel, joinModel, load } from '../frames.mjs';
import { byCode } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await load();

const P = '2020-misumi-hfs5', // a slotted 20 x 20 with a Ø4.2 mm bore down its middle
  TUBE = 'tube-al-20x20x2'; // a square tube, 2 mm walls, hollow inside
const fails = (ops, p = P) =>
  byCode(beamModel(p, { length: 300, ops }).findings, 'beam.op').filter((f) => f.level === 'fail');
const through = (at, more = {}) => ({ op: 'drill', at, diameter: 5, through: 'beam', ...more });

test('a through hole from the top and one from the front at the same distance fail, naming both and the place', () => {
  const met = fails([through('top@100'), through('front@100')]);
  assert.equal(met.length, 1);
  assert.match(met[0].text, /the drill at front@100 \(Ø5 mm\) meets the drill at top@100 \(Ø5 mm\) inside the beam/);
  assert.match(met[0].text, /100 mm from end a/);
  // both holes by their place in the list and their address, where they meet, and how far apart clears them
  assert.deepEqual(met[0].refs, { op: 1, at: 'front@100', with: 0 });
  assert.deepEqual(met[0].values, { a: 100, b: 100, at: 100, move: 5 });
});

test('the same two holes 20 mm apart along the beam pass', () => {
  assert.deepEqual(fails([through('top@100'), through('front@120')]), []);
  // and moved by what the finding asks, a diameter here, they are clear
  assert.deepEqual(fails([through('top@100'), through('front@105')]), []);
});

test('holes through one wall each meet where they are wider than the bore between them', () => {
  // each Ø5 hole stops at the Ø4.2 bore, 2.1 mm off the middle, and is 2.5 mm wide either side of its line: the two
  // share a corner of the metal beside the bore
  const met = fails([
    { op: 'drill', at: 'top@150', diameter: 5 },
    { op: 'drill', at: 'front@150', diameter: 5 },
  ]);
  assert.equal(met.length, 1);
  assert.deepEqual(met[0].refs, { op: 1, at: 'front@150', with: 0 });
  // Ø4 holes, narrower than the bore, open into it and never reach each other
  assert.deepEqual(
    fails([
      { op: 'drill', at: 'top@150', diameter: 4 },
      { op: 'drill', at: 'front@150', diameter: 4 },
    ]),
    [],
  );
});

test('holes that share space only where the section has no metal pass', () => {
  // right through a tube from the top and from the front: four holes in four walls, crossing in the hollow
  assert.deepEqual(fails([through('top@100'), through('front@100')], TUBE), []);
  // Ø2.5 holes right through the 2020 cross inside its Ø4.2 bore
  assert.deepEqual(fails([through('top@100', { diameter: 2.5 }), through('front@100', { diameter: 2.5 })]), []);
});

test('holes a little apart along the beam are as wide as they both are at one place along it', () => {
  // Ø3.2 holes through the 2020, 1.6 mm apart: what they share is widest half way between, 1.6 mm less 0.8 mm along it,
  // √(1.6² - 0.8²) = 1.386 mm off each middle line, so its corner is 1.96 mm out, inside the bore's 2.1 mm
  const pair = (z) => [through('top@100', { diameter: 3.2 }), through(`front@${z}`, { diameter: 3.2 })];
  assert.deepEqual(fails(pair(101.6)), []);
  // at one place the corner is 1.6 × √2 = 2.26 mm out, in the metal round the bore
  assert.equal(fails(pair(100)).length, 1);
  // and so it is 0.8 mm apart: √(1.6² - 0.4²) × √2 = 2.19 mm
  assert.equal(fails(pair(100.8)).length, 1);
});

test('holes from opposite faces are compared by their depths and their edges', () => {
  // side by side, 3 mm apart, each right through: their edges cross in both walls
  const met = fails([through('top@100'), through('bottom@103')], TUBE);
  assert.equal(met.length, 1);
  assert.match(met[0].text, /the drill at bottom@103 \(Ø5 mm\) meets the drill at top@100 \(Ø5 mm\)/);
  assert.deepEqual(met[0].values, { a: 103, b: 100, at: 101.5, move: 2 });
  // each through its own wall only: the hollow is between them
  assert.deepEqual(
    fails(
      [
        { op: 'drill', at: 'top@100', diameter: 5 },
        { op: 'drill', at: 'bottom@103', diameter: 5 },
      ],
      TUBE,
    ),
    [],
  );
  // a seat from below round a hole from above, on one line: a step, as on one face
  assert.deepEqual(
    fails([
      { op: 'drill', at: 'top@100', thread: 'M5', through: 'beam' },
      { op: 'counterbore', at: 'bottom@100', thread: 'M5' },
    ]),
    [],
  );
});

test('two holes that both say they are meant to cross pass, and one that says so alone does not', () => {
  assert.deepEqual(fails([through('top@100', { cross: true }), through('front@100', { cross: true })]), []);
  const one = fails([through('top@100', { cross: true }), through('front@100')]);
  assert.equal(one.length, 1);
  assert.match(one[0].text, /if they are meant to cross, give both cross: true/);
  // the worked-out operation keeps what was said
  const b = beamModel(P, { length: 300, ops: [through('top@100', { cross: true }), through('front@140')] });
  assert.deepEqual(
    b.ops.filter((o) => o.op === 'drill').map((o) => o.cross ?? false),
    [true, false],
  );
  // cross is true or false
  assert.throws(
    () => beamModel(P, { length: 300, ops: [through('top@100', { cross: 'yes' })] }),
    (e) => e.code === 'frames.input' && e.field === 'cross' && e.got === 'yes',
  );
});

test("two blind joins at one height on an upright cross their key holes and pass; an end-tap join's hole does not say cross", () => {
  const rail = beamModel(P, { length: 200 }),
    post = beamModel(P, { length: 300 });
  // a beam across meets the post's back, a beam along its top, both 120 mm up it
  const across = joinModel('blind', { beam: rail, end: 'a' }, { beam: post, address: 'back@120' }),
    along = joinModel('blind', { beam: rail, end: 'a' }, { beam: post, address: 'top@120' });
  const ops = [...across.b.ops, ...along.b.ops];
  assert.deepEqual(
    ops.map((o) => [o.op, o.at, o.through, o.cross]),
    [
      ['access', 'front.1@120', 'beam', true],
      ['access', 'bottom.1@120', 'beam', true],
    ],
  );
  assert.deepEqual(fails(ops), []);
  // the same two holes written by hand, not said to cross, meet in the middle of the post
  assert.equal(fails(ops.map(({ cross, ...o }) => o)).length, 1);
  // an end-tap join's hole holds its screw: two at one height run into each other
  const tapped = [
    joinModel('end-tap', { beam: rail, end: 'a' }, { beam: post, address: 'back@120' }),
    joinModel('end-tap', { beam: rail, end: 'a' }, { beam: post, address: 'top@120' }),
  ].flatMap((j) => j.b.ops);
  assert.deepEqual(
    tapped.map((o) => o.cross ?? false),
    [false, false],
  );
  assert.equal(fails(tapped).length, 1);
});
