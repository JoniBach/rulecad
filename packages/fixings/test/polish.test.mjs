// Small faults that misled fixings' users, each held here (issue #545, from the November 2026 review, fixings F9 to
// F13). A refusal of a force, a torque or a stress said "in mm"; lengthFor dropped a length written in the screw's
// name without a word; a captive nut's pause fell between two layers; a threaded hole never said which screw it was
// drawn for; "a M8 thread"; 'M3.0' was no thread; and a hole_comp of 5 mm drew an 8.4 mm M3 hole in silence.
// Two more from the same issue wait on the owner and are not here: how far a screw reaches past a nut, and whether a
// threaded hole is drawn for a bought screw unless told.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  preload,
  torqueFor,
  stripping,
  seating,
  screwLoad,
  printedBoltModel,
  magnetModel,
  pinModel,
  annularSnapModel,
  lengthFor,
  captiveNutModel,
  captiveNut,
  threadModel,
  fixingModel,
  parseName,
  holeModel,
  counterboreModel,
  countersinkModel,
  nutPocketModel,
  magnetSeatModel,
  load,
} from '../fixings.mjs';
import { positive, a, PLAUSIBLE } from '../model.mjs';
import { firstByCode, byCode } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the package loads its sets when asked, issue #509)
await load();

// What a call is refused with, or a failed test where it is taken
const refusal = (call) => {
  try {
    call();
  } catch (e) {
    return e;
  }
  return assert.fail('the call was taken, where it should be refused');
};

// ---------- units in refusals ----------
// Every option of the package that is a force, a torque or a stress, each given a figure it must refuse
const NOT_LENGTHS = [
  ['a tightening torque', 'N·mm', () => preload('M3', { torque: -1 })],
  ['a clamp force', 'N', () => preload('M3', { force: 0 })],
  ['a proof stress', 'MPa', () => preload('M3', { force: 100, proof: -1 })],
  ['the force a torque is wanted for', 'N', () => torqueFor('M3', { force: -1 })],
  ["a thread's load", 'N', () => stripping('M3', { depth: 6, material: 'pla', load: -1 })],
  ['the force under a head', 'N', () => seating('M3', { material: 'pla', force: -1 })],
  ['the most a seat takes', 'N', () => screwLoad('M3', { tension: 10, depth: 6, material: 'pla', most: -1 })],
  ["a printed bolt's load", 'N', () => printedBoltModel('M10x30', { load: -1 })],
  ["a magnet's pull", 'N', () => magnetModel('disc magnet 8x3', { pull: -1 })],
  ["the load on a magnet's hold", 'N', () => magnetModel('disc magnet 8x3', { load: -1 })],
  ['the load across a pin', 'N', () => pinModel('dowel 3x12', { load: -1 })],
  ['the pull along a pin', 'N', () => pinModel('dowel 3x12', { pull: -1 })],
  ["a snap's pull", 'N', () => annularSnapModel({ diameter: 60, wall: 1.6, skirt: 6 }, { pull: -1 })],
  ["a snap's push", 'N', () => annularSnapModel({ diameter: 60, wall: 1.6, skirt: 6 }, { push: -1 })],
];

test('no refusal of a force, a torque or a stress says it is in mm: each says its own unit, once', () => {
  for (const [what, unit, call] of NOT_LENGTHS) {
    const e = refusal(call);
    assert.equal(e.code, 'fixings.input', what);
    assert.match(e.message, /is a number above 0 \(got /, `${what}: nothing between "above 0" and what it got`);
    assert.doesNotMatch(e.message, /, in mm\b/, `${what} is not a length`);
    assert.ok(e.message.includes(`in ${unit})`), `${what} says ${unit}: ${e.message}`);
  }
});

test('a length is still refused in mm, and one whose name says mm says it once', () => {
  assert.match(refusal(() => holeModel('M3', { depth: -2 })).message, /depth is a number above 0, in mm \(got -2\)/);
  const hole = refusal(() => stripping('M3', { depth: 6, material: 'pla', hole: -1 })).message;
  assert.match(hole, /hole \(its diameter, in mm\) is a number above 0 \(got -1\)/);
  assert.equal(hole.match(/in mm/g).length, 1, 'mm is said once');
  // (a name with "in" in its brackets and no unit there is still a length, said in mm)
  const engaged = refusal(() => printedBoltModel('M10x30', { depth: -1 })).message;
  assert.match(engaged, /depth \(thread engaged in the nut\) is a number above 0, in mm \(got -1\)/);
});

test('positive() says the unit it is handed where the name says none, and mm where it is handed none', () => {
  assert.equal(positive('sum', 'stress', 12, 'MPa'), 12);
  assert.match(refusal(() => positive('sum', 'stress', -1, 'MPa')).message, /^sum: stress is a number above 0, in MPa/);
  assert.match(refusal(() => positive('sum', 'depth', 0)).message, /^sum: depth is a number above 0, in mm \(got 0\)/);
});

test('a refusal shows NaN and Infinity as themselves, not as null', () => {
  assert.match(refusal(() => preload('M3', { force: NaN })).message, /\(got NaN\)/);
  assert.match(refusal(() => preload('M3', { force: Infinity })).message, /\(got Infinity\)/);
  assert.match(refusal(() => holeModel('M3', { depth: -Infinity })).message, /\(got -Infinity\)/);
});

// ---------- a length written in the screw's name ----------
test('lengthFor judges a length written in the name, and still gives back the shortest sold that fits', () => {
  // 3 mm of stack into an M3 insert 5.7 mm long: 3 mm of thread asked, so 6 mm is the shortest sold that fits, and a
  // 20 mm screw would go 17 mm into 5.7 mm of room
  const long = lengthFor(3, 'M3x20 cap', { into: 'insert' });
  assert.equal(long.name, 'M3x6 cap');
  const said = firstByCode(long, 'lengthFor.named');
  assert.ok(said, 'the 20 mm asked for is spoken of');
  assert.equal(said.level, 'warn');
  assert.deepEqual(said.values, { length: 20, engaged: 17, need: 3, chosen: 6 });
  assert.deepEqual(said.refs, { screw: 'M3x20 cap', fits: 'long', chosen: 'M3x6 cap' });
  assert.match(said.text, /the length named does not fit: M3x20 cap would bottom out/);
  assert.match(said.text, /M3x6 cap is the sold length that fits/);

  // a 5 mm screw engages 2 mm of the 3 asked
  const short = firstByCode(lengthFor(3, 'M3x5 cap', { into: 'insert' }), 'lengthFor.named');
  assert.equal(short.level, 'warn');
  assert.equal(short.refs.fits, 'short');
  assert.deepEqual(short.values, { length: 5, engaged: 2, need: 3, chosen: 6 });
});

test('a named length that fits passes, whether it is the shortest or a longer one, and a bare thread says nothing', () => {
  const same = firstByCode(lengthFor(3, 'M3x6 cap', { into: 'insert' }), 'lengthFor.named');
  assert.equal(same.level, 'pass');
  assert.equal(same.refs.fits, 'fits');
  assert.match(same.text, /M3x6 cap, the length named, is the shortest sold that fits/);

  // into a nut with no limit past it, 8 mm fits too: the 6 mm one is still the one given back
  const longer = lengthFor(3, 'M3x8 cap', { into: 'nut' });
  assert.equal(longer.name, 'M3x6 cap');
  const fitsToo = firstByCode(longer, 'lengthFor.named');
  assert.equal(fitsToo.level, 'pass');
  assert.deepEqual(fitsToo.refs, { screw: 'M3x8 cap', fits: 'fits', chosen: 'M3x6 cap' });
  assert.match(fitsToo.text, /fits too/);

  assert.equal(byCode(lengthFor(3, 'M3', { into: 'insert' }), 'lengthFor.named').length, 0);
  assert.equal(byCode(lengthFor(3, 'M3 button', { into: 'insert' }), 'lengthFor.named').length, 0);
});

test('a named length that would fit but is not sold is not passed: it says so, and names the sold one', () => {
  // m3.lengths has 8 and 10 mm, and no 9: 9 mm engages 6 mm of a nut that asks 2.4
  const l = lengthFor(3, 'M3x9 cap', { into: 'nut' }),
    said = firstByCode(l, 'lengthFor.named');
  assert.equal(l.name, 'M3x6 cap');
  assert.equal(said.level, 'warn');
  assert.deepEqual(said.refs, { screw: 'M3x9 cap', fits: 'fits', chosen: 'M3x6 cap', sold: false });
  assert.match(said.text, /M3x9 cap, the length named, would fit, but it is not a length sold \(m3\.lengths\)/);
  assert.match(said.text, /M3x6 cap is the shortest sold that fits/);
  // a printed screw is printed at any length, so a half millimetre is no fault
  const printed = lengthFor(6, 'M8x26.5 hex printed', { into: { kind: 'thread', depth: 22, material: 'pla' } });
  assert.equal(firstByCode(printed, 'lengthFor.named').level, 'pass');
});

// ---------- a captive nut's pause ----------
test("a captive nut's pause is a whole number of layers, and its words name that height and its layer", () => {
  // The floor at 3.1 mm on 0.2 mm layers: the nut's 2.4 mm and a layer make 2.6 mm, to 5.7 mm, between layers 28
  // (5.6 mm) and 29 (5.8 mm). The pause is the first whole layer that leaves the nut its slack: layer 29, at 5.8 mm
  const off = captiveNutModel('M3', { at: [0, 0, 3.1] });
  assert.equal(off.pause, 5.8);
  assert.equal(off.layer, 29);
  assert.equal(off.height, 2.7, 'the walls end at the pause');
  const pause = firstByCode(off, 'captiveNut.pause');
  assert.deepEqual(pause.values, { pause: 5.8, layer: 29, height: 0.2 });
  assert.match(pause.text, /pause the print at z = 5\.8 mm, once layer 29 is down/);
  const drawn = firstByCode(off, 'captiveNut.drawn');
  assert.equal(drawn.values.raised, 0.1);
  assert.match(drawn.text, /0\.1 mm more so its walls end on a whole layer/);
  // the solid is the model's: its pocket is as high as the walls
  assert.equal(captiveNut('M3', { at: [0, 0, 3.1] }).model.height, 2.7);
});

test('a captive nut on a floor that is on a layer is drawn as it was, and every floor pauses on a layer', () => {
  const on = captiveNutModel('M3', { at: [0, 0, 3] });
  assert.deepEqual([on.pause, on.layer, on.height], [5.6, 28, 2.6]);
  assert.equal('raised' in firstByCode(on, 'captiveNut.drawn').values, false);
  for (let z = 0; z <= 4; z += 0.05) {
    const m = captiveNutModel('M3', { at: [0, 0, +z.toFixed(2)] }),
      text = firstByCode(m, 'captiveNut.pause').text;
    assert.ok(Math.abs(m.pause - m.layer * 0.2) < 1e-9, `z = ${z.toFixed(2)}: ${m.pause} mm is layer ${m.layer}`);
    assert.ok(m.height >= 2.6 - 1e-9 && m.height < 2.8 - 1e-9, `the walls are raised by less than a layer`);
    assert.ok(text.includes(`z = ${m.pause} mm, once layer ${m.layer} is down`), text);
  }
});

test("a crumb left by a sum in the floor's height does not raise a captive nut's pocket by a layer", () => {
  const c = captiveNutModel('M3', { at: [0, 0, 3.0000005] });
  assert.deepEqual([c.pause, c.layer, c.height], [5.6, 28, 2.6]);
  assert.equal('raised' in firstByCode(c, 'captiveNut.drawn').values, false);
});

// ---------- a threaded hole's mate ----------
test('a threaded hole says which screw it is drawn for, and how to ask for a bought one', () => {
  const byDefault = holeModel('M6', { kind: 'thread', depth: 15 }),
    said = firstByCode(byDefault, 'hole.drawn');
  assert.equal(said.refs.mate, 'printed');
  assert.match(said.text, /drawn for a printed screw, the default/);
  assert.match(said.text, /for a bought screw give mate: 'bought'/);

  // told the screw is bought, the hole takes the whole of x1c.thread_gap (0.2 mm on the radius) where it took half
  const bought = holeModel('M6', { kind: 'thread', depth: 15, mate: 'bought' }),
    boughtSaid = firstByCode(bought, 'hole.drawn');
  assert.equal(boughtSaid.refs.mate, 'bought');
  assert.match(boughtSaid.text, /drawn for a bought screw \(mate: 'bought'\)/);
  assert.equal(bought.diameter, 6.5);
  assert.equal(byDefault.diameter, 6.3);

  const told = firstByCode(holeModel('M6', { kind: 'thread', depth: 15, mate: 'printed' }), 'hole.drawn');
  assert.match(told.text, /drawn for a printed screw \(mate: 'printed'\)/);
});

// ---------- names ----------
test('a thread is said with its article: an M8, an 8 x 1.25, a Tr8x2, a 1/4-20 UNC', () => {
  const tooShort = (spec) => refusal(() => threadModel(spec, { length: 0.5 }));
  assert.equal(tooShort('M8').code, 'fixings.fit');
  assert.match(tooShort('M8').message, /threadModel: an M8 thread 0\.5 mm long is shorter/);
  assert.match(tooShort({ form: 'metric', diameter: 8, pitch: 1.25 }).message, /: an 8 x 1\.25 thread 0\.5 mm long/);
  assert.match(tooShort('Tr8x2').message, /: a Tr8x2 thread 0\.5 mm long/);
  assert.match(tooShort('1/4-20').message, /: a 1\/4-20 UNC thread 0\.5 mm long/);
  assert.deepEqual(['M3', '8-32 UNC', '11 x 1', '18 x 2.5', '10-24 UNC', '110 x 4', 'PT K30'].map(a), [
    'an M3',
    'an 8-32 UNC',
    'an 11 x 1',
    'an 18 x 2.5',
    'a 10-24 UNC',
    'a 110 x 4',
    'a PT K30',
  ]);
});

test("a metric size is read as a number: 'M3.0' is M3, 'M2.50' is M2.5, and 'M10' is still M10", () => {
  assert.equal(fixingModel('M3.0x12').name, 'M3x12 cap');
  assert.equal(fixingModel('M3.0').thread, 'M3');
  assert.deepEqual(
    ['M3.0', 'M2.50', 'M2.5', 'M10', 'M10.0', 'm 3.00 x 12'].map((n) => parseName(n).thread),
    ['M3', 'M2.5', 'M2.5', 'M10', 'M10', 'M3'],
  );
  assert.equal(parseName('M3.0x12').length, 12);
});

test("a workspace's own set for a thread it writes as 'M3.0' or 'M3.50' is still found by that name", () => {
  const own = (thread, across) => ({
    name: `own_${across}`,
    rules: {
      thread: { value: thread, kind: 'given', source: 'a test' },
      thread_form: { value: 'metric', kind: 'given', source: 'a test' },
      major_diameter: { value: across, unit: 'mm', kind: 'given', source: 'a test' },
      pitch: { value: 0.6, unit: 'mm', kind: 'given', source: 'a test' },
    },
  });
  const sets = [own('M3.50', 3.5), own('M3.0', 3)];
  for (const n of ['M3.50', 'M3.5']) assert.equal(fixingModel(n, {}, { sets }).set, 'own_3.5', n);
  for (const n of ['M3.0', 'M3']) assert.equal(fixingModel(n, {}, { sets }).set, 'own_3', n);
});

test("a fixing handed in where another belongs is said with its article: 'an insert, not a screw'", () => {
  assert.match(refusal(() => lengthFor(6, 'M3 insert', { into: 'nut' })).message, /is an insert, not a screw/);
  assert.match(refusal(() => lengthFor(6, 'M3 nut', { into: 'nut' })).message, /is a nut, not a screw/);
});

// ---------- a printer's figure far out ----------
test('a hole_comp over 1 mm is used as given, and every hole and seat drawn from it warns', () => {
  const wild = { hole_comp: 5 },
    hole = holeModel('M3', { printer: wild });
  assert.equal(hole.diameter, 8.4, 'the figure is used as it was given');
  const said = firstByCode(hole, 'printer.figure');
  assert.ok(said, 'an 8.4 mm M3 hole is not drawn without a word');
  assert.equal(said.level, 'warn');
  assert.deepEqual(said.values, { value: 5, most: PLAUSIBLE.hole_comp.most });
  assert.equal(said.refs.rule, "the printer's hole_comp");
  assert.match(said.text, /more than a printer plausibly has/);

  const drawnFromIt = [
    counterboreModel('M3', { printer: wild }),
    countersinkModel('M3', { printer: wild }),
    nutPocketModel('M3', { printer: wild }),
    captiveNutModel('M3', { printer: wild }),
    magnetSeatModel('disc magnet 8x3', { printer: wild }),
    pinModel('dowel 3x12', { printer: wild }),
    threadModel('M10', { length: 20, printer: wild, gap: 0 }),
  ];
  for (const m of drawnFromIt) assert.equal(byCode(m, 'printer.figure').length, 1);
});

test('a hole_comp of 1 mm or less says nothing, and neither does a hole that adds none', () => {
  assert.equal(PLAUSIBLE.hole_comp.most, 1);
  for (const printer of [undefined, { hole_comp: 0.15 }, { hole_comp: 1 }])
    assert.equal(byCode(holeModel('M3', { printer }), 'printer.figure').length, 0);
  // (a pilot is drawn as its figure stands, with no hole compensation, so the figure is not read)
  assert.equal(byCode(holeModel('M3', { kind: 'pilot', printer: { hole_comp: 5 } }), 'printer.figure').length, 0);
});
