// Refusals carry a code (issue #1002): what every exported function refuses has a `code`, one this package's codes.mjs
// lists, with the `field` refused and the value it `got`, so a program branches on the code and never on the words.
// Refusals of each kind are pinned, with their words. Then every function is handed wrong arguments, and sound ones
// with each value in them given wrong in turn: whatever is thrown must carry a listed code, never a raw JavaScript error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mx from '@rulecad/rules/mx.mjs';
import pico from '@rulecad/rules/pico.mjs';
import do35 from '@rulecad/rules/do35.mjs';
import jlcpcb from '@rulecad/rules/jlcpcb.mjs';
import * as pcb from '@rulecad/pcb';
import { codes } from '@rulecad/pcb/codes';
import { codes as fixingsCodes } from '@rulecad/fixings/codes';
import { keyboard } from '../keyboard.mjs';
import { layerChanges } from '../route-input.mjs';
import { loadRouter } from '../router.mjs';
import { unmirroredBackText } from '../kicad.mjs';

const caught = async (f) => {
  try {
    await f();
  } catch (e) {
    return e;
  }
  assert.fail('expected a refusal');
};
const values = (set) => Object.fromEntries(Object.entries(set.rules).map(([key, rule]) => [key, rule.value]));

// a board with a part, a net and a track, routed by nobody
const chip = (name, x, more = {}) => ({
  name,
  ftype: 'simple_chip',
  layer: 'top',
  x,
  y: 0,
  pads: [
    { pin: 'pin1', x: 0, y: 0, hole: 0.8, outer: 1.6 },
    { pin: 'pin2', smd: true, x: 3, y: 0, w: 1, h: 1 },
  ],
  ...more,
});
const diode = {
  ...chip('D1', 0),
  ftype: 'simple_diode',
  y: 6,
  pads: [
    { pin: 'cathode', x: 0, y: 0, hole: 0.8, outer: 1.6 },
    { pin: 'anode', x: 4, y: 0, hole: 0.8, outer: 1.6 },
  ],
};
const board = (more = {}) => ({
  center: { x: 0, y: 0 },
  width: 30,
  height: 20,
  thickness: 1.6,
  track: 0.3,
  parts: [chip('U1', -8), chip('U2', 5)],
  holes: [{ x: 12, y: 8, d: 2 }],
  traces: [{ from: ['U1', 'pin1'], to: ['U2', 'pin1'], width: 0.3, path: [{ x: 0, y: 4, layer: 'top' }] }],
  silk: [{ text: 'hi', x: 0, y: -8, size: 1 }],
  ...more,
});
const route = async () => ({ traces: [] }),
  render = (more, o = { route }) => pcb.render(board(more), o);
const planes = { layers: 4, traces: [], planes: { GND: { layer: 'inner1', pins: ['U1.pin1', 'U2.pin2'] } } };

// a KiCad board of two parts, a track, a via and a filled zone
const KICAD = `(kicad_pcb (version 20221018) (general (thickness 1.6))
  (layers (0 "F.Cu" signal) (1 "In1.Cu" signal) (2 "In2.Cu" signal) (31 "B.Cu" signal))
  (net 1 "GND") (net 2 "A")
  (footprint "J:IC" (layer "F.Cu") (at 10 10) (property "Reference" "U1")
    (pad "1" smd rect (at 0 0) (size 1 0.5) (layers "F.Cu") (net 1 "GND"))
    (pad "2" thru_hole oval (at 4 0) (size 2 1.2) (drill oval 1.2 0.6) (layers "*.Cu") (net 2 "A"))
    (pad "3" smd rect (at 7 0) (size 1 1) (layers "F.Cu")) (pad "4" smd rect (at 9 0) (size 1 1) (layers "F.Cu")))
  (footprint "R:R" (layer "F.Cu") (at 20 16) (property "Reference" "R1")
    (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu") (net 1 "GND"))
    (pad "2" smd rect (at 2 0) (size 1 1) (layers "F.Cu") (net 2 "A")))
  (gr_rect (start 0 0) (end 30 30) (layer "Edge.Cuts"))
  (segment (start 14 10) (end 22 10) (width 0.25) (layer "F.Cu") (net 2))
  (segment (start 22 10) (end 22 16) (width 0.25) (layer "F.Cu") (net 2))
  (via (at 18 10) (size 0.8) (drill 0.4) (layers "F.Cu" "B.Cu") (net 2))
  (zone (net 1) (net_name "GND") (layer "In1.Cu")))`;
const kicad = (from, to) => () => pcb.fromKicadPcb(KICAD.replace(from, to));
const circuit = pcb.fromKicadPcb(KICAD);
const mod = (pad) => () => pcb.fromKicad(`(footprint "X" ${pad})`);
const m = values(mx);
const NET = { traces: [], nets: { A: ['U1.pin2', 'U2.pin2'] }, clearance: 0.2, via_pad: 0.8, via_hole: 0.3 };
const PLAIN = { type: 'pcb_board', center: { x: 0, y: 0 }, width: 20, height: 10 };
// (a keyboard's values, sound but for the row its controller is under)
const KEYS = pcb.keyGrid(4, 6, 19.05),
  UNDER = {
    ...{ track: 0.3, clear: 0.3, margin: 4, controller: 'under', mcu_row: -1, mcu_side: 'left' },
    ...{ mx: m, pico: values(pico), sod123: { pad_x: 1.6, pad_w: 1, pad_h: 1.2 }, jlcpcb: values(jlcpcb) },
  };

const CASES = [
  // [the call, code, field, got, the whole message, or where it is long how it starts]
  // a board's values, named where they are in it
  [
    () => pcb.render(null),
    'pcb.input',
    'board',
    null,
    'the board is an object ({ center, width, height, thickness, parts, ... }), not null',
  ],
  [
    () => render({ width: 'wide' }),
    'pcb.input',
    'board.width',
    'wide',
    /^the board needs a size: its width is "wide", and it must be a number above 0, in mm/,
  ],
  [
    () => render({ parts: [chip('U1', NaN)] }),
    'pcb.input',
    'board.parts[0].x',
    NaN,
    'part U1: x is NaN, and it must be a number, in mm',
  ],
  [
    () => render({ holes: [{ x: 0, y: 'up', d: 2 }] }),
    'pcb.input',
    'board.holes[0].y',
    'up',
    'the board\'s hole 1: y is "up", and it must be a number, in mm',
  ],
  [
    () => render({ parts: [chip('U1', 0, { rotation: 45 })], traces: [] }),
    'pcb.input',
    'board.parts[0].rotation',
    45,
    "a part's rotation is 45°: boards take 0, 90, 180 or 270",
  ],
  [
    () => render({ outline: [{ x: 0, y: 0 }] }),
    'pcb.input',
    'board.outline',
    [{ x: 0, y: 0 }],
    'a board outline needs at least 3 points',
  ],
  [
    () => render({ silk: [{ text: 'hi', x: 0, y: 0, layer: 'front' }] }),
    'pcb.input',
    'board.silk[0].layer',
    'front',
    /^the board's silkscreen 1 \("hi"\): its layer is "front"/,
  ],
  [() => render({ layers: 3 }), 'pcb.input', 'board.layers', 3, 'a board has 2, 4 or 6 copper layers, not 3'],
  [
    () => render({ nets: { A: ['U1'] } }),
    'pcb.input',
    'board.nets.A',
    'U1',
    'net A: "U1" should name a part and a pin, like U1.GND',
  ],
  [
    () => render({ track: undefined, nets: { A: ['U1.pin1', 'U2.pin1'] } }),
    'pcb.input',
    'board.track',
    undefined,
    /^net A: no track width\. Give the board a track width/,
  ],
  [
    () => render({ parts: [chip('U1', 0, { pads: [{ pin: 'pin1', smd: true, x: 0, y: 0, w: 'wide', h: 1 }] })] }),
    'pcb.input',
    'board.parts[0].pads[0].w',
    'wide',
    'part U1, pad pin1: board.parts[0].pads[0].w is a number above 0 (got "wide")',
  ],
  // an argument, and a value inside one
  [
    () => pcb.mountHole('M2', 0, 0, { fit: 'snug' }),
    'pcb.input',
    'fit',
    'snug',
    /^mountHole: .*fit is .*\(got "snug"\)/,
  ],
  [
    () => pcb.header('J1', 0, 0, { pitch: 2.54, drill: 1, pad: 1.7 }, { pins: 2.5 }),
    'pcb.input',
    'pins',
    2.5,
    /^header J1: how many pins\? pins is 2\.5/,
  ],
  [
    () => pcb.mx('K1', 0, 0, { ...m, pcb_pin1_x: 'left' }),
    'pcb.input',
    'm.pcb_pin1_x',
    'left',
    'mx K1: m.pcb_pin1_x is a number (got "left")',
  ],
  [
    () => pcb.clone({ ...circuit, parts: [{ ...circuit.parts[0], pads: [{ pin: '1' }] }] }),
    'pcb.input',
    'circuit.parts[0].pads[0].x',
    undefined,
    'clone: circuit.parts[0].pads[0].x is a number (got nothing)',
  ],
  [
    () => pcb.shape.rect(4, 5, { at: 3 }),
    'pcb.input',
    'o.at',
    3,
    'shape.rect: o.at is a pair of numbers, [x, y] (got 3)',
  ],
  [
    () => pcb.moveGroup(circuit, ['U1'], { turn: 45 }),
    'pcb.input',
    'move.turn',
    45,
    'moveGroup: turn in quarter turns (0, 90, 180, 270), not 45',
  ],
  [
    () => pcb.outputs([{ type: 'pcb_trace', route: [{ x: 0, y: 0 }] }]),
    'pcb.input',
    'json',
    [{ type: 'pcb_trace', route: [{ x: 0, y: 0 }] }],
    "outputs: json is a board's Circuit JSON, and this has no pcb_board in it",
  ],
  [
    () => pcb.mountHole('M2', 0, 0, { set: { clearance: NaN } }),
    'pcb.input',
    'set.clearance',
    NaN,
    "mountHole: set.clearance is the hole's diameter for M2, in mm, above 0 (got NaN)",
  ],
  [
    () => keyboard(UNDER, KEYS),
    'pcb.input',
    'v.mcu_row',
    -1,
    'keyboard: v.mcu_row is a whole number, 0 or more (got -1)',
  ],
  [
    () => pcb.solids([PLAIN, { type: 'pcb_hole', x: 0, y: 0, hole_diameter: Infinity }], { thickness: 1.6 }),
    'pcb.input',
    'json[1].hole_diameter',
    Infinity,
    'solids: json[1].hole_diameter is a finite size (got Infinity)',
  ],
  [
    () => pcb.partModels([{ type: 'cad_component', rulecad_model: { boxes: [], x: 7n, y: 0 } }], { thickness: 1.6 }),
    'pcb.input',
    'json[0].rulecad_model.x',
    7n,
    'partModels: json[0].rulecad_model.x is a number (got 7)',
  ],
  // what a route function of the caller's gives back
  [
    () => render({ ...NET, autoroute: true }, { route: async () => ({}) }),
    'pcb.input',
    'o.route.traces',
    undefined,
    'render, what its route function gave back: o.route.traces is a list of tracks (got nothing)',
  ],
  // a name there is none of
  [
    () => pcb.withFootprint(circuit, undefined, []),
    'pcb.name',
    'ref',
    undefined,
    'withFootprint: no part undefined in the circuit',
  ],
  [() => render({ nets: { A: ['U1.pin1', 'U9.pin1'] } }), 'pcb.name', 'board.nets.A', 'U9.pin1', 'no port U9.pin1'],
  [
    () => render({ ...planes, planes: { GND: { layer: 'top', pins: [] } } }),
    'pcb.name',
    'board.planes.GND.layer',
    'top',
    'plane GND: "top" isn\'t an inner layer of this board (inner1, inner2)',
  ],
  [
    () => render({ ...planes, planes: { GND: { layer: 'inner1', pins: ['U1.pin7'] } } }),
    'pcb.name',
    'board.planes.GND.pins',
    'U1.pin7',
    'plane GND: no pin U1.pin7',
  ],
  [
    () => render({ parts: [{ name: 'R1', footprint: 'no such', x: 0, y: 0 }], traces: [] }),
    'pcb.name',
    'board.parts[0].footprint',
    'no such',
    /^part R1: "no such" is no footprint @tscircuit\/footprinter makes/,
  ],
  [() => pcb.mountHole('M2', 0, 0, { size: 3 }), 'pcb.name', 'size', 3, /^mountHole: .*no option "size"/],
  [
    () => pcb.arrange(circuit, { U9: { x: 1 } }),
    'pcb.name',
    'moves.U9',
    { x: 1 },
    'arrange: no part U9 in the circuit',
  ],
  [() => pcb.withFootprint(circuit, 'U9', []), 'pcb.name', 'ref', 'U9', 'withFootprint: no part U9 in the circuit'],
  [
    () => pcb.addPins(circuit, 'R1', [{ pin: '3', net: 'NEW' }]),
    'pcb.name',
    'pads[0].net',
    'NEW',
    'addPins: no net NEW in the source (give joins: [...] for a new net)',
  ],
  // sound values that do not go together
  [
    () => render({ nets: { A: ['U1.pin1', 'U2.pin1'], B: ['U1.pin1', 'U2.pin2'] } }),
    'pcb.fit',
    'board.nets.B',
    'U1.pin1',
    /^U1\.pin1 is in two nets, A and B: a pin is on one net/,
  ],
  [
    () => render({ ...planes, layers: 2 }),
    'pcb.fit',
    'board.layers',
    2,
    'planes need a board of 4 layers or more (board.layers): the outer two carry the tracks',
  ],
  [
    () => render({ parts: [diode], traces: [], nets: { A: ['D1.cathode', 'D1.anode'] } }),
    'pcb.fit',
    'board.nets.A',
    ['D1.cathode', 'D1.anode'],
    /^net A: it joins both ends of diode D1/,
  ],
  [
    () => pcb.shape.rounded(10, 4, 3),
    'pcb.fit',
    'r',
    3,
    /^shape\.rounded: a corner radius of 3 mm is more than half the shorter side/,
  ],
  [() => pcb.mountHole('M2', 0, 0, { d: 1.5 }), 'pcb.fit', 'd', 1.5, /^mountHole: .*a 1\.5 mm hole is no wider/],
  [
    () => pcb.moveGroup({ ...circuit, routing: undefined }, ['U1'], {}, { keep: true }),
    'pcb.fit',
    'circuit.routing',
    undefined,
    "moveGroup: keep needs the source's tracks (circuit.routing, from fromKicadPcb)",
  ],
  [
    () => pcb.solids([PLAIN, { type: 'pcb_hole', x: 0, y: 0, hole_diameter: 1000 }], { thickness: 1.6 }),
    'pcb.fit',
    'json',
    [PLAIN, { type: 'pcb_hole', x: 0, y: 0, hole_diameter: 1000 }],
    'solids: the holes take away all of the board: a hole is larger than it',
  ],
  // text that is no KiCad file, or has something missing
  [
    () => pcb.fromKicadPcb('hello'),
    'pcb.file',
    'text',
    'hello',
    'not a KiCad board: a .kicad_pcb starts with (kicad_pcb',
  ],
  [
    () => pcb.fromKicadPcb('(kicad_pcb (a)'),
    'pcb.file',
    'text',
    '(kicad_pcb (a)',
    'not a KiCad file: a "(" is never closed',
  ],
  [
    kicad('(layer "Edge.Cuts")', '(layer "F.Fab")'),
    'pcb.file',
    'text',
    KICAD.slice(0, 80),
    'no board outline: nothing is drawn on Edge.Cuts',
  ],
  [
    kicad('(drill oval 1.2 0.6)', '(drill (offset 0.2 0))'),
    'pcb.file',
    'text',
    '(drill (offset ...))',
    'the KiCad board: footprint "J:IC"\'s pad "2" has no (drill d): it says (drill (offset ...))',
  ],
  [kicad('(at 20 16)', ''), 'pcb.file', 'text', undefined, 'the KiCad board: footprint "R:R" has no (at x y)'],
  [
    kicad('(size 0.8)', '(size wide)'),
    'pcb.file',
    'text',
    '(size wide)',
    'the KiCad board: via 1 has no (size d): it says (size wide)',
  ],
  [
    mod('(pad "1" thru_hole circle (at 0 0) (size 2 2) (layers "*.Cu"))'),
    'pcb.file',
    'text',
    '(at 0 0) (size 2 2)',
    'fromKicad: pad "1" is a through-hole pad with no drill',
  ],
  // (a pad of no kind KiCad has, and a pad or a hole with something missing, were left out without a word)
  [
    mod('(pad "1" contact rect (at 0 0) (size 1 2) (layers "F.Cu"))'),
    'pcb.file',
    'text',
    'contact',
    /^fromKicad: pad "1" is of kind "contact"/,
  ],
  [
    mod('(pad "1" smd rect (at 0 0) (size wide 2) (layers "F.Cu"))'),
    'pcb.file',
    'text',
    '(size wide 2)',
    'fromKicad: pad "1" has no (size w h): it says (size wide 2)',
  ],
  [
    mod('(pad "1" smd rect (at 0 0 round) (size 1 2) (layers "F.Cu"))'),
    'pcb.file',
    'text',
    '(at 0 0 round)',
    'fromKicad: pad "1" has no (at x y): it says (at 0 0 round)',
  ],
  [
    mod('(pad "" np_thru_hole circle (at 0 0) (size 2 2) (layers "*.Cu"))'),
    'pcb.file',
    'text',
    undefined,
    'fromKicad: pad "" has no (drill d)',
  ],
  [
    mod('(pad "1" smd rect (at 0 0) (size 1 2) (layers "F.Cu")'),
    'pcb.file',
    'text',
    '(footprint "X" (pad "1" smd rect (at 0 0) (size 1 2) (layers "F.Cu"))',
    'not a KiCad file: a "(" is never closed',
  ],
  [mod(''), 'pcb.file', 'text', '(footprint "X" )', 'fromKicad: the footprint has no pads'],
  // more than is read
  [
    () => pcb.wrlMesh('coordIndex [0,1,2,-1] point [0 0 0, 1 0 0, 0 1 0]', 1, { triangles: 0 }),
    'pcb.limit',
    'text',
    'coordIndex [0,1,2,-1] point [0 0 0, 1 0 0, 0 1 0]',
    /^the VRML model has more than 0 /,
  ],
  // what the autorouter leaves, and the router itself
  [
    () => render({ nets: { A: ['U1.pin2', 'U2.pin2'] } }),
    'pcb.unrouted',
    'board.autoroute',
    undefined,
    "1 connections have no track and the board isn't autorouted",
  ],
  [
    () => layerChanges([{ route_type: 'through_obstacle', start: { x: 1, y: 2 }, end: { x: 1, y: 2 } }], []),
    'pcb.unrouted',
    'board.parts',
    { x: 1, y: 2 },
    /^the autorouter ran a track through a part at \(1\.00, 2\.00\) mm/,
  ],
  [
    () =>
      loadRouter(
        async () => ({}),
        async () => '0.0.1',
      ),
    'pcb.router',
    '@tscircuit/capacity-autorouter',
    '0.0.1',
    /and the autorouter installed is version 0\.0\.1, where/,
  ],
  // the fab files
  [
    () => unmirroredBackText([{ type: 'nonmirrored_text_on_back_layer', items: [{ description: 'U1' }] }]),
    'pcb.fab',
    'json',
    { type: 'nonmirrored_text_on_back_layer', items: [{ description: 'U1' }] },
    /^no fab files: 1 texts on the back of the board aren't mirrored/,
  ],
];

test('each kind of refusal: its code, field, value and words', async () => {
  for (const [f, code, field, got, words] of CASES) {
    const e = await caught(f);
    assert.deepEqual([e.code, e.field, e.got], [code, field, got], e.message);
    if (typeof words === 'string') assert.equal(e.message, words);
    else assert.match(e.message, words);
  }
});

test('the codes the package lists for its refusals are the ones pinned here', () => {
  const listed = Object.keys(codes).filter((code) => codes[code].levels.includes('refused'));
  assert.deepEqual([...new Set(CASES.map(([, code]) => code))].sort(), listed.sort());
});

test("a refusal's stack starts at the function that refused, not in the helper", async () => {
  for (const [f] of CASES) {
    const first = (await caught(f)).stack.split('\n').find((line) => /^ +at /.test(line));
    assert.doesNotMatch(first, /at refuse |refuse\.mjs/);
  }
  // (and however deep in an argument the value is, the call that gave it is near the top)
  const mine = () => pcb.clone({ ...circuit, parts: [{ ...circuit.parts[0], pads: [{ pin: '1' }] }] });
  assert.match((await caught(mine)).stack.split('\n').slice(1, 5).join('\n'), /at mine /);
});

// A refusal another library made on the way (a thread fixings has none of) carries that library's code
const LISTED = { ...fixingsCodes, ...codes };
const refused = (e) =>
  (LISTED[e.code]?.levels.includes('refused') && typeof e.field === 'string' && 'got' in e) ||
  e.code === 'rules.unknown';
const said = (v) => {
  try {
    return JSON.stringify(v)?.slice(0, 80);
  } catch {
    return String(v);
  }
};

const WRONG = [
  [],
  [undefined],
  [null],
  [5],
  ['nonsense'],
  [{}],
  [[]],
  [[null]],
  [null, null, null, null, null],
  [{}, null, null],
  [{}, {}, {}, {}],
  [[], {}, {}, {}],
  [[{ type: 'pcb_board' }], {}, {}],
  [circuit, null, null, null],
  [circuit, 'U1', null],
  ['A1', 0, 0, null, null],
  ['A1', 0, 0, {}, null],
  ['M2', 0, 0, null],
  [4, 4, null, null],
  [4, null],
];
// (what the board checks run, and the solver planesReady loads, take no argument of a caller's)
const NOT_CALLED = ['BOARD_CHECKS', 'planesReady', 'routeStore'];

test('everything pcb exports refuses wrong arguments with a listed code, never a raw JavaScript error', async () => {
  const uncoded = [];
  let refusals = 0;
  const { shape, ...rest } = pcb;
  const calls = [...Object.entries(rest), ...Object.entries(shape).map(([k, f]) => [`shape.${k}`, f])];
  for (const [name, f] of calls) {
    if (typeof f !== 'function' || NOT_CALLED.includes(name)) continue;
    for (const args of WRONG)
      try {
        await f(...args);
      } catch (e) {
        refusals++;
        if (!refused(e)) uncoded.push(`${name}(${args.map(said).join(', ')}): ${e}`);
      }
  }
  assert.ok(refusals > 500, `the wrong arguments are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});

// Sound calls: every value in their arguments, however deep, is given wrong in turn
const BAD = [null, undefined, NaN, -1, 'nonsense', {}, [null], 7n];
// Every place in a value, itself and what it holds, as the keys that lead to it (the first two of a list)
const places = (v, at = []) => [
  at,
  ...(v && typeof v === 'object'
    ? Object.keys(v).flatMap((k, i) => (Array.isArray(v) && i > 1 ? [] : places(v[k], [...at, k])))
    : []),
];
const put = (v, [k, ...rest], bad) =>
  k === undefined ? bad : Object.assign(Array.isArray(v) ? [...v] : { ...v }, { [k]: put(v[k], rest, bad) });

const [u1, r1] = circuit.parts,
  // (without what no call here reads, so the changes tried stay few)
  lean = { parts: circuit.parts, nets: circuit.nets, planes: circuit.planes, routing: circuit.routing },
  limits = { jlcpcb: values(jlcpcb) },
  full = board({
    ...planes,
    parts: [chip('U1', -8, { rotation: 90, courtyard: { w: 4, h: 4 }, sch: { x: 0, y: 0 } }), chip('U2', 5)],
    clearance: 0.2,
    via_pad: 0.8,
    via_hole: 0.3,
  }),
  strip = { pitch: 2.54, kind: 'socket', height: 8, spacer: 2, thickness: 1.6 };
// (a part with two pins joined inside it, and a track to one of them)
const JOINED = [
  {
    type: 'source_component',
    source_component_id: 'c',
    name: 'U1',
    internally_connected_source_port_ids: [['a', 'b']],
  },
  { type: 'source_port', source_port_id: 'a', source_component_id: 'c', name: 'pin1', port_hints: ['1'] },
  { type: 'source_port', source_port_id: 'b', source_component_id: 'c', name: 'pin2' },
  { type: 'source_trace', source_trace_id: 't', connected_source_port_ids: ['a', 'b'], connected_source_net_ids: [] },
];
const SOUND = [
  ['shape.rounded', [8, 5, 1, { at: [1, 2], segments: 4 }]],
  ['shape.ring', [1, 2, { gap: 0.3, angle: 10, segments: 8, at: [0, 0] }]],
  ['shape.polygon', [[[0, 0], [1, 0], [1, 1]], { at: [1, 1] }]], // prettier-ignore
  ['inside', [pcb.shape.rect(3, 3), 1, 1]],
  ['mountHole', ['M2', 1, 2, { fit: 'close', keepout: 3 }]],
  ['mx', ['K1', 0, 0, m, {}]],
  ['pico', ['U1', 0, 0, values(pico)]],
  ['do35', ['D1', 0, 0, values(do35), { rotation: 90, thickness: 1.6 }]],
  ['header', ['J1', 0, 0, { pitch: 2.54, drill: 1, pad: 1.7 }, { pins: 3, sch: { x: 0, y: 0 } }]],
  ['stripModel', [4, strip]],
  ['pinHeaders', [[{ x: 0, y: 0 }], { thickness: 1.6, pin: 0.64 }]],
  ['footprint', ['R1', { pads: [{ pin: '1', x: 0, y: 0, hole: 1, outer: 2 }], holes: [{ x: 1, y: 1, d: 1 }] }, 0, 0]],
  ['fromLayout', [[{ index: 0, x: 0, y: 0 }], 19.05]],
  ['laneOrder', [[{ id: 'a', from: 0, to: 2 }]]],
  ['padsOnBoard', [u1]],
  ['withFootprint', [lean, 'R1', r1.pads]],
  ['addPins', [lean, 'R1', [{ pin: '9', net: 'NEW', joins: ['U1.3'], x: 0, y: 2 }]]],
  ['learnPlacement', [lean, { anchor: 4 }]],
  ['arrange', [lean, { U1: { x: 1, y: 2, rotation: 90 } }, pcb.learnPlacement(circuit)]],
  ['moveGroup', [lean, ['U1', 'R1'], { turn: 90, dx: 1, dy: 1 }, { keep: true }]],
  ['clearLabels', [[{ text: 'A', x: 0, y: 0, size: 1 }], lean, { reach: 1, step: 0.5, gap: 0.1 }]],
  ['placementChecks', [lean]],
  ['sourceEdgeGap', [circuit]],
  ['sameCircuit', [JOINED, { parts: [], nets: {} }]],
  ['clone', [lean, { planes: ['GND'], layers: 4 }]],
  ['render', [full, { route }]],
];

test('a sound call with one value in it given wrong is answered, or refused with a listed code', async () => {
  const json = await pcb.render(full, { route });
  // (of a board's Circuit JSON, one element of each type, among the rest as they are)
  const firsts = json.filter((e, i) => json.findIndex((o) => o.type === e.type && o.shape === e.shape) === i);
  const calls = [
    ...SOUND.map(([name, args]) => [name, (...a) => name.split('.').reduce((o, k) => o[k], pcb)(...a), args]),
    ...['outputs', 'parts', 'holes', 'viaHoleGaps', 'views'].flatMap((name) =>
      firsts.map((e) => [`${name} ${e.type}`, (q) => pcb[name](json.map((o) => (o === e ? q : o))), [e]]),
    ),
    ...firsts.map((e) => [
      `solids ${e.type}`,
      (q) => pcb.solids(json.map((o) => (o === e ? q : o)), { thickness: 1.6, models: {} }), // prettier-ignore
      [e],
    ]),
    [
      'render, a route given back',
      (routed) => pcb.render(board({ ...NET, autoroute: true, smooth: true }), { route: async () => routed }),
      [
        {
          traces: [
            {
              source_trace_id: 'source_trace_0',
              route: [
                { route_type: 'wire', x: -5, y: 0, width: 0.3, layer: 'top' },
                { route_type: 'wire', x: 8, y: 0, width: 0.3, layer: 'top' },
              ],
              vias: [{ x: 2, y: 3, hole_diameter: 0.3, outer_diameter: 0.8, from_layer: 'top', to_layer: 'bottom' }],
            },
          ],
        },
      ],
    ],
    ['checks', (v, matrix) => pcb.checks(json, v, matrix), [limits, { keys: [{ row: 0, col: 0 }], rows: { 0: 1 }, cols: { 0: 2 } }]], // prettier-ignore
  ];
  const uncoded = [];
  let refusals = 0;
  for (const [name, f, args] of calls) {
    await f(...args); // sound as it stands
    for (const at of places(args).slice(1))
      for (const bad of BAD)
        try {
          await f(...put(args, at, bad));
        } catch (e) {
          refusals++;
          if (!refused(e))
            uncoded.push(`${name}, ${at.join('.')} = ${typeof bad === 'bigint' ? bad : said(bad)}: ${e}`);
        }
  }
  assert.ok(refusals > 3000, `the wrong values are refused (${refusals})`);
  assert.deepEqual(uncoded, []);
});

test("a picture that can't be drawn leaves no folder behind, and says why", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-picture-'));
  try {
    const json = (await pcb.render(board(), { route })).map((e) => (e.type === 'pcb_smtpad' ? { ...e, layer: -1 } : e));
    const e = await caught(() => pcb.png(json, path.join(dir, 'made', 'board.png')));
    assert.deepEqual([e.code, e.field, e.got], ['pcb.input', 'json', json]);
    assert.match(e.message, /^png: json is a board's Circuit JSON, and what draws it can't read this one: /);
    assert.ok(e.cause instanceof Error);
    assert.deepEqual(fs.readdirSync(dir), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a way of routing that can't take the board gives way to the next", async () => {
  // (one of the autorouter's functions, which is no way of routing: it stopped the build with a JavaScript error)
  const router = await import('@tscircuit/capacity-autorouter');
  const pipeline = Object.keys(router).find((k) => typeof router[k] === 'function' && !router[k].prototype);
  assert.ok(pipeline);
  const json = await pcb.render(
    board({ traces: [], nets: { A: ['U1.pin2', 'U2.pin2'] }, autoroute: true, clearance: 0.2, via_pad: 0.8, via_hole: 0.3, pipeline }), // prettier-ignore
  );
  assert.ok(json.some((e) => e.type === 'pcb_trace' && e.rulecad_routed));
});
