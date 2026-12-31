// Each board check run alone, on the smallest board that gives its finding (#487): checks() is a loop over
// BOARD_CHECKS, each a function of the context boardContext makes. Most run on an empty 20 mm board with the one thing
// added that the check is about; a few on a context written out by hand. Where one check leaves something to another,
// the hand-over is tested too: a hole through a shaped board's edge is makeable's, a hole with no size takes the
// smallest drill's tick away, and what a clone's source has too is said by asTheSource, KiCad's with tscircuit's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  render,
  boardContext,
  checks,
  BOARD_CHECKS,
  footprint,
  fromKicad,
  hybridSwitch,
  mx,
  part,
  pico,
  pinHeaders,
  shape,
  xiao,
} from '@rulecad/pcb';

const ruleSet = (name) =>
  Object.fromEntries(
    Object.entries(createRequire(import.meta.url)(`@rulecad/rules/${name}.json`).rules).map(([k, r]) => [k, r.value]),
  );
const jlcpcb = ruleSet('jlcpcb');
const named = Object.fromEntries(BOARD_CHECKS.map((f) => [f.name, f]));
const empty = await render({
  center: { x: 0, y: 0 },
  width: 20,
  height: 20,
  thickness: 1.6,
  track: 0.25,
  parts: [],
  nets: {},
});
const noKicad = { kicadDrc: async () => null };
// The context of the empty board with these elements added (and its pcb_board given these fields)
const on = (extra = [], { board = {}, matrix, source } = {}) =>
  boardContext(
    [...structuredClone(empty).map((e) => (e.type === 'pcb_board' ? { ...e, ...board } : e)), ...extra],
    { jlcpcb },
    matrix,
    source,
    noKicad,
  );
// One check alone on that board
const alone = async (name, extra, o) => named[name](await on(extra, o));
const said = (found) => found.map((f) => `${f.level}: ${f.text}`);
// A finding's verdict and the numbers behind it, where only those are tested (the words are said()'s)
const verdict = (found) => found.map((f) => [f.level, f.code, f.values]);
const wire = (x, y, width = 0.2, layer = 'top') => ({ x, y, width, layer, route_type: 'wire' });
const trace = (id, route, more = {}) => ({ type: 'pcb_trace', pcb_trace_id: id, route, ...more });
const via = (x, y, hole, outer, more = {}) => ({
  type: 'pcb_via',
  pcb_via_id: `pcb_via_${x}_${y}`,
  x,
  y,
  hole_diameter: hole,
  outer_diameter: outer,
  layers: ['top', 'bottom'],
  ...more,
});

test('the list holds the checks in the order checks() runs them', () => {
  assert.deepEqual(
    BOARD_CHECKS.map((f) => f.name),
    [
      'designRules',
      'routed',
      'planeCopper',
      'keptRouting',
      'repairCut',
      'finish',
      'tracksAndGaps',
      'makeable',
      'ringsAndVias',
      'viaHoleToTrack',
      'silkscreen',
      'undrillable',
      'unplatedHoles',
      'smallestDrill',
      'shapedBoard',
      'castellatedHoles',
      'price',
      'wiring',
      'kicadCheck',
      'asTheSource',
      'sameAsSource',
      'tscircuitNotes',
    ],
  );
});

test("designRules: an error on the board fails; tscircuit's checks unable to read it fail by name", async () => {
  assert.deepEqual(said(await alone('designRules')), [
    "pass: tscircuit's design checks: no errors (traces, clearances, holes, board edge)",
  ]);
  assert.deepEqual(said(await alone('designRules', [{ type: 'pcb_trace_error', message: 'a trace error' }])), [
    'fail: 1 design-rule errors: a trace error',
  ]);
  assert.deepEqual(said(named.designRules({ json: [], drc: { found: [], unread: new Error('a hole has no size') } })), [
    "fail: tscircuit's design checks couldn't read the board (a hole has no size): see below",
  ]);
});

// ---------- a part at the board's edge ----------

// An edge connector as KiCad draws one (BUS_PCIexpress_x1's contacts, 0.7 by 4.3 mm and 1 mm apart, six of its places):
// its courtyard, the room for the socket, reaches 1.8 mm past the ends of its contacts
const CONNECTOR = fromKicad(`(footprint "Edge" (layer "F.Cu")
  (fp_rect (start -3.35 -3.95) (end 3.35 3.95) (layer "F.CrtYd"))
${[0, 1, 2, 3, 4, 5]
  .flatMap((i) =>
    ['F', 'B'].map(
      (s) => `  (pad "${s}${i}" connect rect (at ${i - 2.5} 0) (size 0.7 4.3) (layers "${s}.Cu" "${s}.Mask"))`,
    ),
  )
  .join('\n')})`);
// A 30 mm board, its edges at 15, with these parts
const by = (parts, more = {}) =>
  render({ center: { x: 0, y: 0 }, width: 30, height: 30, thickness: 1.6, track: 0.25, parts, nets: {}, ...more });
const coded = (found) => found.map((f) => `${f.level} ${f.code}`);
const drcOn = (json) => boardContext(json, { jlcpcb }, undefined, undefined, noKicad);
const drc = async (json) => named.designRules(await drcOn(json));
// The parts said to pass the edge, each with how far (mm): the board fails for them, and nothing is said of a body
const outside = async (parts, more) => {
  const ctx = await drcOn(await by([parts].flat(), more)),
    found = named.designRules(ctx),
    past = ctx.drc.found
      .map((e) => e.message?.match(/^Component (\S+) extends outside board boundaries by (\S+)mm/))
      .filter(Boolean);
  assert.deepEqual(coded(found), ['fail pcb.drc']);
  return Object.fromEntries(past.map(([, name, far]) => [name, Number(far)]));
};
// (and the part named as not judged, with how far its courtyard passes the edge)
const NOT_JUDGED = (name, past) => ['info', 'pcb.drc.body', { parts: [{ part: name, past }] }];
const CLEAN = ['pass', 'pcb.drc', { errors: 0 }];
const two = (name, x, y, o) =>
  footprint(name, { pads: [-1, 1].map((at, i) => ({ pin: `${i + 1}`, smd: true, x: at, y: 0, w: 0.8, h: 0.9 })), ...o }, x, y); // prettier-ignore

test("an edge connector whose courtyard alone reaches past the board's edge has no failed check, and what is not judged is said", async () => {
  // (its contacts end 0.5 mm inside the edge; KiCad's check is asked too, where it is installed)
  const J1 = footprint('J1', CONNECTOR, 0, -12.35);
  assert.deepEqual(CONNECTOR.courtyard, { w: 6.7, h: 7.9 });
  for (const parts of [[J1], [J1, part('R1', '0603', 0, 0)]]) {
    const json = await by(parts),
      found = await checks(json, { jlcpcb });
    assert.deepEqual(said(found.filter((f) => f.level === 'fail')), []);
    assert.deepEqual(verdict(await drc(json)), [CLEAN, NOT_JUDGED('J1', 1.3)]);
  }
  // each way round, and on the back
  const ways = [{ rotation: 90, x: 12.35, y: 0 }, { rotation: 180, y: 12.35 }, { layer: 'bottom' }]; // prettier-ignore
  for (const more of ways)
    assert.deepEqual(verdict(await drc(await by([{ ...J1, ...more }]))), [CLEAN, NOT_JUDGED('J1', 1.3)]);
  // and well inside the board there is nothing to say
  assert.deepEqual(verdict(await drc(await by([{ ...J1, y: 0 }]))), [CLEAN]);
});

test('a part whose pads pass the edge fails for its pads, by how far they pass, whatever its courtyard', async () => {
  // (the contacts end 0.4 mm past the edge, the courtyard 2.2 mm)
  for (const courtyard of [CONNECTOR.courtyard, null])
    assert.deepEqual(await outside(footprint('J1', { ...CONNECTOR, courtyard }, 0, -13.25)), { J1: 0.4 });
  // a locating peg's hole past the edge, and pads and a courtyard inside it
  const peg = { ...two('J2', 0, -12), holes: [{ x: 0, y: -2.5, d: 1.2 }] };
  assert.deepEqual(await outside({ ...peg, courtyard: { w: 4, h: 5 } }), { J2: 0.1 });
});

test('a second fault on a board with an edge connector is still said', async () => {
  const J1 = footprint('J1', CONNECTOR, 0, -12.35);
  // another part past the edge, and nothing said of J1's courtyard but that its body isn't judged
  const [fault, body, ...rest] = await drc(await by([J1, two('R1', 14.5, 0)]));
  assert.match(
    fault.text,
    /^2 design-rule errors: SMT pad R1\.pin2 violates .*; Component R1 extends outside .* by 0\.9mm/,
  );
  assert.deepEqual([fault.level, ...verdict([body]), rest], ['fail', NOT_JUDGED('J1', 1.3), []]);
  // one courtyard over another: the room each part keeps, which is what a courtyard is for
  const [near] = await drc(await by([J1, two('R1', 0, -8.2, { courtyard: { w: 3, h: 2 } })]));
  assert.equal(near.text, '1 design-rule errors: Courtyard of J1 overlaps with courtyard of R1');
});

test('a part whose body passes the edge fails, its pads inside or not', async () => {
  const [m, c, p, x] = ['mx', 'choc', 'pico', 'xiao'].map(ruleSet);
  // the kit's own parts, whose body it knows: the pins inside, the body 1 mm past the edge
  assert.deepEqual(await outside(mx('K1', 16 - m.pcb_body / 2, 0, m)), { K1: 1 });
  assert.deepEqual(await outside(hybridSwitch('K1', 16 - Math.max(m.pcb_body, c.pcb_body) / 2, 0, m, c)), { K1: 1 });
  assert.deepEqual(await outside(xiao('U1', 16 - x.width / 2, 0, x)), { U1: 1 });
  assert.deepEqual(await outside(pico('U1', 21 - p.width / 2, 0, p), { width: 40, height: 60 }), { U1: 1 });
  // a body given: beside a courtyard or without one, in the middle of the part or off it, turned with it and mirrored
  const chip = (o) => ({ ...two('U1', 0, -13), ...o });
  assert.deepEqual(await outside(chip({ body: { w: 4, h: 5 }, courtyard: { w: 6, h: 9 } })), { U1: 0.5 });
  assert.deepEqual(await outside(chip({ body: { w: 4, h: 5 } })), { U1: 0.5 });
  assert.deepEqual(await outside(chip({ body: { w: 4, h: 2, y: -1.3 } })), { U1: 0.3 });
  assert.deepEqual(await outside(chip({ x: 13, y: 0, rotation: 90, body: { w: 4, h: 2, y: -1.3 } })), { U1: 0.3 });
  assert.deepEqual(await outside(chip({ x: -12, y: 0, layer: 'bottom', body: { w: 2, h: 2, x: 2.2 } })), { U1: 0.2 });
  const inside = { w: 4, h: 3 };
  assert.deepEqual(verdict(await drc(await by([chip({ body: inside })]))), [CLEAN]);
  assert.deepEqual(verdict(await drc(await by([chip({ body: inside, courtyard: { w: 6, h: 9 } })]))), [CLEAN]);
  // the body in a footprint's data, and in part()'s options
  const data = { pads: CONNECTOR.pads, courtyard: CONNECTOR.courtyard, body: { w: 6, h: 6 } };
  assert.deepEqual(await outside(footprint('J1', data, 0, -12.35)), { J1: 0.35 });
  assert.deepEqual(await outside(part('J1', 'soic8', 0, -12, { body: { w: 5, h: 7 } })), { J1: 0.5 });
  await assert.rejects(by([chip({ body: { w: 4 } })]), { code: 'pcb.input', field: 'board.parts[0].body.h' });
});

// A two-pad part whose 3D model reaches 4 mm to one side of its pads and 0.5 mm to the other
const modelled = (o) => ({
  ...two('U1', 0, -12, { courtyard: { w: 5, h: 9 } }),
  model: { boxes: [{ min: [-2, -4, 0], max: [2, 0.5, 1.5] }] },
  ...o,
});

test("a part's 3D model fails it where the model passes the edge, on either side of the board and turned with it", async () => {
  // (toward the edge the model is 1 mm past it; the other way round it is inside, and the courtyard 1.5 mm past)
  const ways = ['top', 'bottom'].flatMap((layer) => {
    const m = layer === 'bottom' ? -1 : 1,
      at = [{}, { y: 12, rotation: 180 }, { x: m * 12, y: 0, rotation: 90 }, { x: m * -12, y: 0, rotation: 270 }];
    return at.map((o) => ({ layer, rotation: 0, ...o }));
  });
  for (const o of ways) assert.deepEqual(await outside(modelled(o)), { U1: 1 }, JSON.stringify(o));
  for (const o of ways) {
    const found = await drc(await by([modelled({ ...o, rotation: (o.rotation + 180) % 360 })]));
    assert.deepEqual(verdict(found), [CLEAN, NOT_JUDGED('U1', 1.5)], `${JSON.stringify(o)}, the other way round`);
  }
});

test('a 3D model inside the edge does not clear a part: a module drawn by its pins alone is still named', async () => {
  const pins = [-1, 0, 1].flatMap((i) => [-7.62, 7.62].map((x) => ({ x, y: i * 2.54 }))),
    pads = pins.map((p, i) => ({ pin: `${i + 1}`, ...p, hole: 1, outer: 1.7 })),
    module = { ...footprint('U1', { pads, courtyard: { w: 20, h: 25 } }, 0, -6), model: pinHeaders(pins) };
  assert.deepEqual(verdict(await drc(await by([module]))), [CLEAN, NOT_JUDGED('U1', 3.5)]);
  // its size given as its body, it fails as it did
  assert.deepEqual(await outside({ ...module, body: { w: 20, h: 25 } }), { U1: 3.5 });
});

test('on a board with an outline a body is not held to the edge, and a part past it is named, its body given or not', async () => {
  const outline = shape.rounded(30, 30, 3),
    found = async (...parts) => drc(await by(parts, { outline })),
    chip = (o) => two('U1', 0, -13, o),
    room = { courtyard: { w: 6, h: 9 } };
  assert.deepEqual(verdict(await found(chip({ ...room, body: { w: 6, h: 10 } }))), [CLEAN, NOT_JUDGED('U1', 3)]);
  assert.deepEqual(verdict(await found(footprint('J1', CONNECTOR, 0, -12.35))), [CLEAN, NOT_JUDGED('J1', 1.3)]);
  assert.deepEqual(verdict(await found(chip(room))), [CLEAN, NOT_JUDGED('U1', 2.5)]);
  assert.deepEqual(verdict(await found(chip({ body: { w: 6, h: 10 } }))), [CLEAN, NOT_JUDGED('U1', 3)]);
  assert.deepEqual(verdict(await found(chip({ ...room, body: { w: 2, h: 2 } }))), [CLEAN, NOT_JUDGED('U1', 2.5)]);
  assert.deepEqual(verdict(await found(mx('K1', 9, 0, ruleSet('mx')))), [CLEAN, NOT_JUDGED('K1', 1)]);
  assert.deepEqual(verdict(await found(chip({ body: { w: 4, h: 3 } }))), [CLEAN]);
  // it is not told to give a body there, and on a board without an outline it is
  const words = async (list) => (await list)[1].text;
  assert.doesNotMatch(await words(found(chip(room))), /body: \{ w, h \}/);
  assert.match(await words(drc(await by([chip(room)]))), /body: \{ w, h \}/);
  // a copper ring on a round board: the box round it passes the edge, it doesn't, and nothing is said
  const ring = footprint('R1', { pads: [{ pin: '1', smd: true, x: 0, y: 14, points: shape.ring(13, 14.5) }] }, 0, 0),
    json = await render({ outline: shape.circle(30), thickness: 1.6, track: 0.25, parts: [ring], nets: {} });
  assert.deepEqual(verdict(await drc(json)), [CLEAN]);
  // and a part whose pads pass the edge fails
  assert.deepEqual(await outside(footprint('J1', CONNECTOR, 0, -17.4), { outline }), { J1: 4.55 });
});

test('the parts not judged are said with how far each passes the edge, the farthest first, and eight at most by name', async () => {
  const parts = Array.from(
      { length: 10 },
      (_, i) =>
      footprint(`U${i}`, { pads: [{ pin: '1', smd: true, x: 0, y: 0, w: 0.8, h: 0.8 }], courtyard: { w: 2, h: 6 + i } }, i * 2.3 - 11, -13), // prettier-ignore
    ),
    [, some] = await drc(await by(parts.slice(0, 2))),
    [, many] = await drc(await by(parts));
  assert.match(some.text, /^U1 by 1\.5 mm, U0 by 1 mm: /);
  assert.deepEqual(some.values, { parts: [{ part: 'U1', past: 1.5 }, { part: 'U0', past: 1 }] }); // prettier-ignore
  assert.match(many.text, /^U9 by 5\.5 mm, .*, U2 by 2 mm, and 2 more: /);
  assert.equal(many.values.parts.length, 10);
  // the least there is: tscircuit gives how far to 0.01 mm
  const [, least] = await drc(await by([two('U1', 0, -13, { courtyard: { w: 6, h: 4.006 } })]));
  assert.match(least.text, /^U1 by under 0\.01 mm: /);
});

test('routed: a connection with no track fails', async () => {
  const st = { type: 'source_trace', source_trace_id: 'source_trace_0', connected_source_port_ids: ['p1', 'p2'] };
  assert.deepEqual(said(await alone('routed', [st])), ['fail: 1 connections have no track']);
  assert.deepEqual(said(await alone('routed')), ['pass: every connection is routed (0 tracks, 0 vias)']);
});

test('planeCopper: a plane net with no copper drawn fails', async () => {
  assert.deepEqual(said(await alone('planeCopper', [{ type: 'source_net', source_net_id: 'n1', name: 'GND' }])), [
    'fail: plane GND: no copper drawn',
  ]);
});

test("keptRouting: a clone's kept track moved off where its source has it fails", async () => {
  const kept = { tracks: [{ layer: 'top', width: 0.2, a: { x: 0, y: 0 }, b: { x: 5, y: 0 } }], vias: [] },
    source = { arranged: { kept } };
  const moved = trace('pcb_trace_0', [wire(0, 1), wire(5, 1)], { rulecad_kept: true }),
    there = trace('pcb_trace_0', [wire(0, 0), wire(5, 0)], { rulecad_kept: true });
  assert.deepEqual(said(await alone('keptRouting', [moved], { source })), [
    "fail: 1 of the source's own tracks and vias aren't where the source has them",
  ]);
  const [laid] = await alone('keptRouting', [there], { source });
  assert.deepEqual([laid.level, laid.code, laid.values.tracks, laid.values.moved], ['pass', 'pcb.kept', 1, 0]);
  assert.deepEqual(await alone('keptRouting', [there]), []); // (not a clone)
});

test('repairCut: repairs the clock cut short warn', async () => {
  assert.deepEqual(verdict(await alone('repairCut', [], { board: { rulecad_repair: { cut: 2 } } })), [
    ['warn', 'pcb.repair.cut', { cut: 2 }],
  ]);
  assert.deepEqual(await alone('repairCut'), []);
});

test('finish: a board with no tracks leaves no pad at an angle', async () => {
  assert.deepEqual(said(await alone('finish')), [
    "pass: finish: every track leaves its SMD pad square to the pad's edge, and no tracks meet at an acute angle",
  ]);
});

test("tracksAndGaps: a track under the fab's least fails; tracks of two nets too near fail", async () => {
  assert.deepEqual(said(await alone('tracksAndGaps', [trace('pcb_trace_0', [wire(0, 0, 0.05), wire(5, 0, 0.05)])])), [
    "fail: a track 0.05 mm wide, under JLCPCB's 0.1 mm",
  ]);
  const near = [
    trace('pcb_trace_0', [wire(0, 0), wire(5, 0)], { source_trace_id: 'a' }),
    trace('pcb_trace_1', [wire(0, 0.25), wire(5, 0.25)], { source_trace_id: 'b' }),
  ];
  assert.deepEqual(said(await alone('tracksAndGaps', near)), [
    "fail: two tracks 0.05 mm apart near (2.5, 0), under JLCPCB's 0.1 mm",
  ]);
  assert.deepEqual(await alone('tracksAndGaps'), []); // (no tracks: nothing measured)
});

test("makeable: two parts of one name, and a hole through the board's edge, can't be made", async () => {
  const twice = [1, 2].map((i) => ({ type: 'source_component', source_component_id: `sc${i}`, name: 'R1' }));
  assert.deepEqual(said(await alone('makeable', twice)), [
    "fail: the board can't be made as drawn: two parts named R1",
  ]);
  const hole = { type: 'pcb_hole', pcb_hole_id: 'pcb_hole_0', x: 10, y: 0, hole_shape: 'circle', hole_diameter: 2 };
  assert.deepEqual(said(await alone('makeable', [hole])), [
    "fail: the board can't be made as drawn: mounting hole 1 (2 mm) breaks through the board's edge by 1 mm at (10, 0)",
  ]);
  assert.deepEqual(await alone('makeable'), []);
});

test("ringsAndVias: a via under the fab's sizes fails; one sized as a clone's source has its vias is said", async () => {
  assert.deepEqual(said(await alone('ringsAndVias', [via(0, 0, 0.1, 0.2)])), [
    "fail: 1 vias under JLCPCB's 0.15 mm hole in a 0.25 mm pad (0.1 in 0.2)",
  ]);
  // (the hand-over: asSourceVia, from the source's via sizes)
  const source = { circuit: { via: { hole: 0.1, pad: 0.2 } } };
  const [ring] = await alone('ringsAndVias', [via(0, 0, 0.1, 0.2)], { source });
  assert.deepEqual([ring.level, ring.code, ring.values.vias, ring.values.as_source], ['pass', 'pcb.ring', 1, 1]);
});

test("viaHoleToTrack: a track of another net too near a via's hole fails", async () => {
  const close = [via(0, 0, 0.3, 0.6), trace('pcb_trace_0', [wire(-3, 0.3), wire(3, 0.3)])];
  assert.deepEqual(said(await alone('viaHoleToTrack', close)), [
    "fail: 1 tracks closer than JLCPCB's 0.2 mm to a via's hole (0.05 mm at 0, 0.3)",
  ]);
  assert.deepEqual(said(await alone('viaHoleToTrack', [via(0, 0, 0.3, 0.6)])), [
    "pass: every via's hole 0.2 mm or more from tracks of other nets",
  ]);
});

test('silkscreen: text smaller than the fab can print fails', async () => {
  const text = { type: 'pcb_silkscreen_text', pcb_silkscreen_text_id: 't1', text: 'R1', font_size: 0.5, layer: 'top' };
  assert.deepEqual(said(await alone('silkscreen', [text])), [
    "fail: silkscreen the fab can't print: 1 texts under 1 mm high (0.5)",
  ]);
});

test("undrillable: a via with no hole size fails by name, and the smallest drill's tick goes", async () => {
  const sizeless = via(1, 2, undefined, 0.6),
    holed = { type: 'pcb_hole', pcb_hole_id: 'pcb_hole_0', x: 0, y: 0, hole_shape: 'circle', hole_diameter: 1 };
  assert.deepEqual(said(await alone('undrillable', [sizeless])), [
    "fail: 1 hole has no size to drill (or no size for the copper round it), so the fab can't make it: a via at (1, 2). Give each its hole's size, and a plated hole or via its pad's",
  ]);
  // (the hand-over: drilled.unsized)
  assert.deepEqual(await alone('smallestDrill', [sizeless, holed]), []);
  assert.deepEqual(said(await alone('smallestDrill', [holed])), ['pass: 1 holes, smallest 1 mm (JLCPCB: 0.15 mm)']);
});

test("unplatedHoles: an unplated hole under the fab's least for them fails", async () => {
  const hole = { type: 'pcb_hole', pcb_hole_id: 'pcb_hole_0', x: 0, y: 0, hole_shape: 'circle', hole_diameter: 0.3 };
  assert.deepEqual(said(await alone('unplatedHoles', [hole])), [
    "fail: an unplated hole of 0.3 mm, under JLCPCB's 0.5 mm for unplated holes",
  ]);
});

test("smallestDrill: a hole under the fab's least drill fails", async () => {
  const hole = { type: 'pcb_hole', pcb_hole_id: 'pcb_hole_0', x: 0, y: 0, hole_shape: 'circle', hole_diameter: 0.1 };
  assert.deepEqual(said(await alone('smallestDrill', [hole])), ["fail: a hole 0.1 mm across, under JLCPCB's 0.15 mm"]);
});

test("shapedBoard: a pad past a shaped board's outline fails; its holes through the edge are left to makeable", async () => {
  const outline = [
      { x: -5, y: -5 },
      { x: 5, y: -5 },
      { x: 5, y: 5 },
      { x: -5, y: 5 },
    ],
    pad = { type: 'pcb_smtpad', pcb_smtpad_id: 'pad1', shape: 'rect', x: 6, y: 0, width: 1, height: 1, layer: 'top' };
  const hand = (json, edgeHoles = []) =>
    named.shapedBoard({ json, board: { outline }, halves: new Set(), reaching: new Set(), edgeHoles });
  assert.deepEqual(said(hand([pad])), ["fail: 1 pads or holes outside the board's outline (first at 6, 0 mm)"]);
  assert.deepEqual(said(hand([], [{}])), [
    'info: shaped board (4 points): its pads are inside it, but not its holes (above)',
  ]);
  assert.deepEqual(said(hand([])), ['pass: shaped board (4 points): all 0 pads and holes inside it']);
  assert.deepEqual(await alone('shapedBoard'), []); // (a rectangular board)
});

test("castellatedHoles: half holes under the fab's least fail", () => {
  const half = (x) => ({ type: 'pcb_plated_hole', x, y: 0, hole_diameter: 0.4, port_hints: ['castellated'] });
  assert.deepEqual(said(named.castellatedHoles({ castellated: [half(0), half(5)], jlcpcb })), [
    "fail: castellated holes: 2 under JLCPCB's 0.6 mm",
  ]);
});

test("price: a board over the fab's cheapest size is priced by quote", async () => {
  assert.deepEqual(said(await alone('price', [], { board: { width: 150 } })), [
    'info: 150.0 × 20.0 mm: over 100 × 100 mm, priced by quote',
  ]);
});

test('wiring: two keys on one GPIO, or a matrix cell used twice, fail', async () => {
  assert.deepEqual(said(await alone('wiring', [], { matrix: { direct: { A: 'GP1', B: 'GP1' } } })), [
    'fail: direct wiring: two keys share a GPIO',
  ]);
  const matrix = {
    keys: [
      { row: 0, col: 0 },
      { row: 0, col: 0 },
    ],
    rows: { 0: 'GP0' },
    cols: { 0: 'GP1' },
  };
  assert.deepEqual(said(await alone('wiring', [], { matrix })), [
    'fail: matrix: two keys share a row and column, or a GPIO is used twice',
  ]);
  assert.deepEqual(await alone('wiring'), []);
});

test("kicadCheck: KiCad's errors fail; KiCad not installed, or not run, is said", async () => {
  const kicad = (result) => named.kicadCheck({ kicad: async () => result });
  assert.deepEqual(
    said(await kicad({ version: '9.0', errors: [{ type: 'clearance', description: 'too near' }], warnings: [] })),
    ["fail: KiCad 9.0's design-rule check: 1 errors (1 clearance); first: too near"],
  );
  assert.deepEqual(said(await kicad(null)), [
    "info: KiCad isn't installed: its design-rule check, a second opinion, skipped",
  ]);
  assert.deepEqual(said(await kicad({ failed: new Error('no board\nmore') })), [
    "warn: KiCad's design-rule check didn't run: no board",
  ]);
  // boardContext hands its own kicadDrc the board and the rules, and runs it once
  let runs = 0;
  const ctx = await boardContext(structuredClone(empty), { jlcpcb }, null, null, {
    kicadDrc: async (json, rules) => (runs++, { version: 'test', errors: [], warnings: [], rules }),
  });
  assert.deepEqual(verdict(await named.kicadCheck(ctx)), [
    ['pass', 'pcb.kicad', { version: 'test', errors: 0, warnings: 0 }],
  ]);
  await named.asTheSource(ctx);
  assert.equal(runs, 1);
});

test("asTheSource: what a clone's source has too is said, tscircuit's then KiCad's", async () => {
  const ctx = {
    drc: { inherited: [{ message: 'SMT pad U1.pin1 violates copper-to-board-edge clearance (0.1mm)' }] },
    kicad: async () => ({
      version: '9.0',
      errors: [],
      warnings: [],
      inherited: [{ message: 'KiCad: Track by the edge' }],
    }),
  };
  assert.deepEqual(said(await named.asTheSource(ctx)), [
    'info: as the source has them, so not failed: SMT pad U1.pin1 violates copper-to-board-edge clearance; KiCad: Track by the edge',
  ]);
  assert.deepEqual(await named.asTheSource({ drc: { inherited: [] }, kicad: async () => null }), []);
});

test("sameAsSource: a clone is checked against its source's circuit and placement", () => {
  assert.deepEqual(said(named.sameAsSource({ json: [], source: { circuit: { parts: [], nets: {} } } })), [
    'pass: same circuit as the source: all 0 nets join the same pins, and no others',
    'pass: placement: all 0 small parts within reach of their anchors, as the source has them',
  ]);
  assert.deepEqual(named.sameAsSource({ json: [] }), []);
});

test("tscircuitNotes: tscircuit's warnings are noted by kind", () => {
  assert.deepEqual(
    said(named.tscircuitNotes({ json: [], drc: { found: [{ type: 'pcb_footprint_overlap_warning' }] } })),
    ['info: tscircuit notes, none about the copper: footprint overlap'],
  );
});

test("KiCad's hand-over: a kept track as near the edge as the source's own is taken out of KiCad's errors and said by asTheSource", async () => {
  // (a clone's kept track 0.4 mm from the edge, copper to edge, as its source's nearest track is: KiCad's edge
  // clearance error on it is the source's design. KiCad places the board 100 mm in, y down)
  const kept = trace('pcb_trace_0', [wire(-5, 9.5), wire(5, 9.5)], { rulecad_kept: true });
  const source = {
    circuit: {
      outline: [
        { x: -10, y: -10 },
        { x: 10, y: -10 },
        { x: 10, y: 10 },
        { x: -10, y: 10 },
      ],
      parts: [],
      routing: { tracks: [{ a: { x: -5, y: 9.5 }, b: { x: 5, y: 9.5 }, width: 0.2 }] },
    },
  };
  const edgeError = (x) => ({
    type: 'copper_edge_clearance',
    description: 'Board edge clearance violation (board setting min 0.5 mm; actual 0.4 mm)',
    items: [{ description: 'Track [Net-1] on F.Cu, length 10 mm', pos: { x: 100 + x, y: 90.5 } }],
  });
  const other = { type: 'clearance', description: 'Clearance violation elsewhere', items: [] };
  const ctx = await boardContext([...structuredClone(empty), kept], { jlcpcb }, null, source, {
    kicadDrc: async () => ({ version: 'test', errors: [edgeError(0), other], warnings: [] }),
  });
  assert.deepEqual(said(await named.kicadCheck(ctx)), [
    "fail: KiCad test's design-rule check: 1 errors (1 clearance); first: Clearance violation elsewhere",
  ]);
  assert.deepEqual(said(await named.asTheSource(ctx)), [
    'info: as the source has them, so not failed: KiCad: Board edge clearance violation',
  ]);
  // (a track the source doesn't have there is KiCad's to fail, and nothing is said as the source's)
  const elsewhere = await boardContext([...structuredClone(empty), kept], { jlcpcb }, null, source, {
    kicadDrc: async () => ({ version: 'test', errors: [edgeError(8)], warnings: [] }),
  });
  assert.deepEqual(verdict(await named.kicadCheck(elsewhere)), [
    ['fail', 'pcb.kicad', { version: 'test', errors: 1, warnings: 0 }],
  ]);
  assert.deepEqual(await named.asTheSource(elsewhere), []);
});

test("the list can't be changed: checks() runs it for everything that imports pcb", () => {
  assert.ok(Object.isFrozen(BOARD_CHECKS));
  assert.throws(() => BOARD_CHECKS.push(() => []), TypeError);
});
