// Every board finding carries a code (#502): pcb.<what was checked>, the same whatever the words say, and values, the
// numbers behind it, so that cad check --json, the viewer and tests key on the code and not on the sentence. Each
// check is given the smallest board that has its fault (an empty 20 mm board with the one thing added that the check
// is about, as checks.test.mjs does; a few on a context written out by hand), and its code and level are asserted.
// The codes are listed in pcb's README beside each check: the last test holds the list to the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { render, boardContext, BOARD_CHECKS, footprint, sameCircuit, placementChecks } from '@rulecad/pcb';
import { finishCircuit } from '@rulecad/smooth';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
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
const on = (extra = [], { board = {}, matrix, source } = {}) =>
  boardContext(
    [...structuredClone(empty).map((e) => (e.type === 'pcb_board' ? { ...e, ...board } : e)), ...extra],
    { jlcpcb },
    matrix,
    source,
    noKicad,
  );
const alone = async (name, extra, o) => named[name](await on(extra, o));
// What a check says, by code and level only: the words are checks.test.mjs's to test
const coded = (found) => found.map((f) => `${f.level} ${f.code}`);
// Every finding is in the kit's shape: a pcb. code, and values (an object, plain enough for JSON)
const shaped = (found) => {
  for (const f of found) {
    assert.match(f.code ?? '', /^pcb\.[a-z]+(\.[a-z]+)*$/, `no pcb. code: ${JSON.stringify(f)}`);
    assert.ok(f.values && typeof f.values === 'object' && !Array.isArray(f.values), `no values: ${f.code}`);
    assert.deepEqual(JSON.parse(JSON.stringify(f.values)), f.values, `${f.code}'s values aren't plain: ${f.values}`);
  }
  return found;
};
const is = async (found, expected) => assert.deepEqual(coded(shaped(await found)), expected);

const wire = (x, y, width = 0.2, layer = 'top') => ({ x, y, width, layer, route_type: 'wire' });
const trace = (id, route, more = {}) => ({ type: 'pcb_trace', pcb_trace_id: id, route, ...more });
const via = (x, y, hole, outer) => ({
  type: 'pcb_via',
  pcb_via_id: `pcb_via_${x}_${y}`,
  x,
  y,
  hole_diameter: hole,
  outer_diameter: outer,
  layers: ['top', 'bottom'],
});
const plated = (x, hole, outer) => ({
  type: 'pcb_plated_hole',
  pcb_plated_hole_id: `ph_${x}`,
  shape: 'circle',
  x,
  y: 0,
  hole_diameter: hole,
  outer_diameter: outer,
  layers: ['top', 'bottom'],
});
const hole = (d) => ({
  type: 'pcb_hole',
  pcb_hole_id: 'pcb_hole_0',
  x: 0,
  y: 0,
  hole_shape: 'circle',
  hole_diameter: d,
});
// (every code the tests below see, to hold the README's list to)
const seen = new Set();
const record = (found) => (found.forEach((f) => seen.add(f.code)), found);

test('designRules: pcb.drc for errors and for none, pcb.drc.unread when its checks could not read the board', async () => {
  await is(alone('designRules').then(record), ['pass pcb.drc']);
  await is(alone('designRules', [{ type: 'pcb_trace_error', message: 'a trace error' }]).then(record), [
    'fail pcb.drc',
  ]);
  await is(record(named.designRules({ json: [], drc: { found: [], unread: new Error('x') } })), [
    'fail pcb.drc.unread',
  ]);
  assert.equal((await alone('designRules', [{ type: 'pcb_trace_error', message: 'e' }]))[0].values.errors, 1);
});

test("designRules: pcb.drc.body for a part whose courtyard alone passes the board's edge, its body not known", async () => {
  const pad = (n) => ({ pin: `${n}`, smd: true, x: n, y: 0, w: 0.8, h: 0.9 }),
    J1 = footprint('J1', { pads: [pad(-1), pad(1)], courtyard: { w: 4, h: 6 } }, 0, -8),
    size = { center: { x: 0, y: 0 }, width: 20, height: 20, thickness: 1.6, track: 0.25 };
  const ctx = async (part) => boardContext(await render({ ...size, parts: [part], nets: {} }), { jlcpcb }, undefined, undefined, noKicad); // prettier-ignore
  const found = record(named.designRules(await ctx(J1)));
  await is(found, ['pass pcb.drc', 'info pcb.drc.body']);
  assert.deepEqual(found[1].values, { parts: [{ part: 'J1', past: 1 }] });
  await is(named.designRules(await ctx({ ...J1, body: { w: 3, h: 3 } })), ['pass pcb.drc']);
});

test('routed: pcb.routed, with the connections left', async () => {
  const st = { type: 'source_trace', source_trace_id: 'source_trace_0', connected_source_port_ids: ['p1', 'p2'] };
  const [f] = record(await alone('routed', [st]));
  await is([f], ['fail pcb.routed']);
  assert.equal(f.values.unrouted, 1);
  await is(alone('routed').then(record), ['pass pcb.routed']);
});

test("planeCopper: pcb.plane.missing for a plane with no copper, pcb.plane for a pad's hole outside its copper", async () => {
  const net = { type: 'source_net', source_net_id: 'n1', name: 'GND' };
  await is(alone('planeCopper', [net]).then(record), ['fail pcb.plane.missing']);
  // (GND poured over the middle 10 mm, and a pad's plated hole joined to it, inside the pour or 3 mm past it)
  const square = [
    { x: -5, y: -5 },
    { x: 5, y: -5 },
    { x: 5, y: 5 },
    { x: -5, y: 5 },
  ];
  const plane = (x) => [
    net,
    {
      type: 'pcb_copper_pour',
      source_net_id: 'n1',
      layer: 'bottom',
      shape: 'brep',
      brep_shape: { outer_ring: { vertices: square }, inner_rings: [] },
    },
    {
      type: 'source_trace',
      source_trace_id: 'st1',
      connected_source_port_ids: ['sp1'],
      connected_source_net_ids: ['n1'],
    },
    { type: 'pcb_port', pcb_port_id: 'pp1', source_port_id: 'sp1' },
    { ...plated(x, 1, 2), pcb_port_id: 'pp1' },
  ];
  const [out] = record(await alone('planeCopper', plane(8)));
  await is([out], ['fail pcb.plane']);
  assert.deepEqual([out.values.net, out.values.outside], ['GND', 1]);
  await is(alone('planeCopper', plane(0)), ['pass pcb.plane']);
});

test("keptRouting: pcb.kept, a clone's own track moved", async () => {
  const kept = { tracks: [{ layer: 'top', width: 0.2, a: { x: 0, y: 0 }, b: { x: 5, y: 0 } }], vias: [] },
    source = { arranged: { kept } };
  await is(alone('keptRouting', [trace('t', [wire(0, 1), wire(5, 1)], { rulecad_kept: true })], { source }), [
    'fail pcb.kept',
  ]);
  await is(
    alone('keptRouting', [trace('t', [wire(0, 0), wire(5, 0)], { rulecad_kept: true })], { source }).then(record),
    ['pass pcb.kept'],
  );
});

test('repairCut: pcb.repair.cut, with the count', async () => {
  const [f] = record(await alone('repairCut', [], { board: { rulecad_repair: { cut: 2 } } }));
  await is([f], ['warn pcb.repair.cut']);
  assert.equal(f.values.cut, 2);
});

test("finish: pcb.finish for a track leaving a pad at an angle (failed if finishing was asked), pcb.finish.source for the source's own", async () => {
  // (one small pad and a track out of it at 45°, as smooth's own tests seed it)
  const board = (more = {}) => [
    { type: 'pcb_board', center: { x: 0, y: 0 }, width: 20, height: 20 },
    {
      type: 'pcb_smtpad',
      pcb_smtpad_id: 'pad0',
      pcb_port_id: 'port0',
      shape: 'rect',
      x: -0.5,
      y: 0,
      width: 0.5,
      height: 0.6,
      layer: 'top',
    },
    { type: 'pcb_port', pcb_port_id: 'port0', source_port_id: 'sp0' },
    { type: 'source_trace', source_trace_id: 'st0', connected_source_port_ids: ['sp0'] },
    { type: 'pcb_trace', pcb_trace_id: 't0', source_trace_id: 'st0', route: [wire(-0.5, 0), wire(-3, 2.5)], ...more },
  ];
  assert.equal(finishCircuit(board()).exits.length, 1, 'the seeded exit is one finishing would square');
  const [warned] = record(await named.finish({ json: board(), board: {} }));
  await is([warned], ['warn pcb.finish']);
  assert.equal(warned.values.exits, 1);
  await is(named.finish({ json: board(), board: { rulecad_finish: true } }), ['fail pcb.finish']);
  await is(named.finish({ json: board({ rulecad_kept: true }), board: {} }).then(record), [
    'pass pcb.finish',
    'warn pcb.finish.source',
  ]);
});

test('tracksAndGaps: pcb.tracks, with the narrowest track and the nearest gap', async () => {
  const [thin] = record(await alone('tracksAndGaps', [trace('t', [wire(0, 0, 0.05), wire(5, 0, 0.05)])]));
  await is([thin], ['fail pcb.tracks']);
  assert.equal(thin.values.width, 0.05);
  const near = [
    trace('t0', [wire(0, 0), wire(5, 0)], { source_trace_id: 'a' }),
    trace('t1', [wire(0, 0.25), wire(5, 0.25)], { source_trace_id: 'b' }),
  ];
  const [close] = await alone('tracksAndGaps', near);
  await is([close], ['fail pcb.tracks']);
  assert.equal(close.values.gap, 0.05);
  await is(alone('tracksAndGaps', [trace('t', [wire(0, 0), wire(5, 0)])]), ['pass pcb.tracks']);
});

test('makeable: pcb.makeable, a board that cannot be made', async () => {
  const twice = [1, 2].map((i) => ({ type: 'source_component', source_component_id: `sc${i}`, name: 'R1' }));
  const [f] = record(await alone('makeable', twice));
  await is([f], ['fail pcb.makeable']);
  assert.deepEqual(f.values.named_twice, ['R1']);
});

test("ringsAndVias: pcb.via.size for a via under the fab's sizes, pcb.ring for a ring under its least (fail), under what it recommends (warn) or not", async () => {
  await is(alone('ringsAndVias', [via(0, 0, 0.1, 0.2)]).then(record), ['fail pcb.via.size']);
  const [thin] = record(await alone('ringsAndVias', [plated(0, 1, 1.2)]));
  await is([thin], ['fail pcb.ring']);
  assert.equal(thin.values.ring, 0.1);
  await is(alone('ringsAndVias', [plated(0, 1, 1.4)]), ['warn pcb.ring']);
  await is(alone('ringsAndVias', [plated(0, 1, 2)]), ['pass pcb.ring']);
});

test("viaHoleToTrack: pcb.via.track, a track too near a via's hole", async () => {
  const [f] = record(await alone('viaHoleToTrack', [via(0, 0, 0.3, 0.6), trace('t', [wire(-3, 0.3), wire(3, 0.3)])]));
  await is([f], ['fail pcb.via.track']);
  assert.equal(f.values.gap, 0.05);
  await is(alone('viaHoleToTrack', [via(0, 0, 0.3, 0.6)]), ['pass pcb.via.track']);
});

test('silkscreen: pcb.silkscreen, text too small to print', async () => {
  const text = { type: 'pcb_silkscreen_text', pcb_silkscreen_text_id: 't1', text: 'R1', font_size: 0.5, layer: 'top' };
  const [f] = record(await alone('silkscreen', [text]));
  await is([f], ['fail pcb.silkscreen']);
  assert.equal(f.values.text, 0.5);
});

test('undrillable, unplatedHoles, smallestDrill: pcb.drill.unsized, pcb.drill.unplated, pcb.drill', async () => {
  await is(alone('undrillable', [via(1, 2, undefined, 0.6)]).then(record), ['fail pcb.drill.unsized']);
  await is(alone('unplatedHoles', [hole(0.3)]).then(record), ['fail pcb.drill.unplated']);
  const [f] = record(await alone('smallestDrill', [hole(0.1)]));
  await is([f], ['fail pcb.drill']);
  assert.equal(f.values.drill, 0.1);
  await is(alone('smallestDrill', [hole(1)]), ['pass pcb.drill']);
});

test("shapedBoard: pcb.outline, a pad past a shaped board's outline", async () => {
  const outline = [
      { x: -5, y: -5 },
      { x: 5, y: -5 },
      { x: 5, y: 5 },
      { x: -5, y: 5 },
    ],
    pad = { type: 'pcb_smtpad', pcb_smtpad_id: 'pad1', shape: 'rect', x: 6, y: 0, width: 1, height: 1, layer: 'top' };
  const hand = (json, edgeHoles = []) =>
    named.shapedBoard({ json, board: { outline }, halves: new Set(), reaching: new Set(), edgeHoles });
  await is(record(hand([pad])), ['fail pcb.outline']);
  await is(hand([], [{}]), ['info pcb.outline']);
  await is(hand([]), ['pass pcb.outline']);
});

test("castellatedHoles: pcb.castellated, half holes under the fab's least", async () => {
  const half = (x, d = 0.4) => ({ type: 'pcb_plated_hole', x, y: 0, hole_diameter: d, port_hints: ['castellated'] });
  await is(record(named.castellatedHoles({ castellated: [half(0), half(5)], jlcpcb })), ['fail pcb.castellated']);
  await is(named.castellatedHoles({ castellated: [half(0, 1), half(5, 1)], jlcpcb }), ['pass pcb.castellated']);
  // (one alone has no gap: null, not Infinity, which JSON can't hold)
  assert.equal(named.castellatedHoles({ castellated: [half(0, 1)], jlcpcb })[0].values.gap, null);
});

test('price: pcb.price, a board over the cheapest size priced by quote', async () => {
  await is(alone('price', [], { board: { width: 150 } }).then(record), ['info pcb.price']);
  await is(alone('price'), ['pass pcb.price']);
});

test('wiring: pcb.wiring, two keys on one GPIO or a matrix cell used twice', async () => {
  await is(alone('wiring', [], { matrix: { direct: { A: 'GP1', B: 'GP1' } } }).then(record), ['fail pcb.wiring']);
  const matrix = {
    keys: [
      { row: 0, col: 0 },
      { row: 0, col: 0 },
    ],
    rows: { 0: 'GP0' },
    cols: { 0: 'GP1' },
  };
  await is(alone('wiring', [], { matrix }), ['fail pcb.wiring']);
});

test("kicadCheck: pcb.kicad for KiCad's errors, pcb.kicad.missing and pcb.kicad.failed when it did not check", async () => {
  const kicad = (result) => named.kicadCheck({ kicad: async () => result });
  await is(
    kicad({ version: '9.0', errors: [{ type: 'clearance', description: 'too near' }], warnings: [] }).then(record),
    ['fail pcb.kicad'],
  );
  await is(kicad(null).then(record), ['info pcb.kicad.missing']);
  await is(kicad({ failed: new Error('no board') }).then(record), ['warn pcb.kicad.failed']);
});

test("asTheSource: pcb.inherited, what a clone's source has too", async () => {
  const ctx = {
    drc: { inherited: [{ message: 'SMT pad U1.pin1 violates copper-to-board-edge clearance (0.1mm)' }] },
    kicad: async () => null,
  };
  await is(named.asTheSource(ctx).then(record), ['info pcb.inherited']);
});

test('tscircuitNotes: pcb.notes', async () => {
  await is(record(named.tscircuitNotes({ json: [], drc: { found: [{ type: 'pcb_footprint_overlap_warning' }] } })), [
    'info pcb.notes',
  ]);
});

// A clone's checks against its source (sameAsSource): three resistors, each two pins, on a board whose traces join what
// they are given
const comp = (n) => ({ type: 'source_component', source_component_id: `sc_${n}`, name: n });
const port = (c, p) => ({
  type: 'source_port',
  source_port_id: `${c}.${p}`,
  source_component_id: `sc_${c}`,
  name: `pin${p}`,
});
const joined = (...ids) => ({ type: 'source_trace', source_trace_id: ids.join('-'), connected_source_port_ids: ids });
const parts = ['R1', 'R2', 'R3', 'R4'].map((ref) => ({
  ref,
  rotation: 0,
  x: 0,
  y: 0,
  layer: 'top',
  pads: ['1', '2'].map((pin, i) => ({ pin, smd: true, x: i, y: 0, w: 0.5, h: 0.5 })),
}));
const board = (...traces) => [
  ...['R1', 'R2', 'R3'].map(comp),
  ...['R1', 'R2', 'R3'].flatMap((c) => [port(c, 1), port(c, 2)]),
  ...traces,
];

test('sameCircuit (sameAsSource): pcb.circuit, or a code for each kind of fault', () => {
  const same = (json, nets) => record(sameCircuit(json, { parts, nets }));
  assert.deepEqual(coded(shaped(same(board(joined('R1.1', 'R2.1')), { A: ['R1.1', 'R2.1'] }))), ['pass pcb.circuit']);
  assert.deepEqual(coded(shaped(same(board(joined('R1.1', 'R2.1')), { A: ['R1.1', 'R3.1'] }))), [
    'fail pcb.circuit.extra',
    'fail pcb.circuit.split',
  ]);
  assert.deepEqual(coded(shaped(same(board(joined('R1.1', 'R2.1')), { A: ['R1.1', 'R2.1', 'R4.1'] }))), [
    'fail pcb.circuit.missing',
  ]);
  assert.deepEqual(
    coded(shaped(same(board(joined('R1.1', 'R2.1', 'R1.2', 'R2.2')), { A: ['R1.1', 'R2.1'], B: ['R1.2', 'R2.2'] }))),
    ['fail pcb.circuit.extra', 'fail pcb.circuit.shorted'], // (each net's pins in the other's)
  );
});

test('placementChecks (sameAsSource): pcb.placement, with the distance, and pcb.placement.missing', () => {
  const u1 = { ref: 'U1', rotation: 0, x: 0, y: 0, pads: [{ pin: '1', x: 0, y: 0, net: 'V' }] },
    c1 = { ref: 'C1', rotation: 0, x: 4, y: 0, pads: [{ pin: '1', x: 0, y: 0, net: 'V' }] },
    rule = { part: 'C1', anchor: 'U1', pin: '1', net: 'V', max: 1.5, source: 1 };
  const [far] = record(shaped(placementChecks({ parts: [u1, c1] }, [rule])));
  assert.deepEqual(coded([far]), ['fail pcb.placement']);
  assert.equal(far.values.distance, 4);
  assert.deepEqual(coded(shaped(placementChecks({ parts: [u1, { ...c1, x: 1 }] }, [rule]))), ['pass pcb.placement']);
  assert.deepEqual(coded(record(shaped(placementChecks({ parts: [u1] }, [rule])))), ['fail pcb.placement.missing']);
  // (an anchor with no such pin leaves no distance to give: null, not Infinity, which JSON can't hold)
  const [none] = shaped(placementChecks({ parts: [u1, c1] }, [{ ...rule, pin: '9' }]));
  assert.deepEqual([none.code, none.values.distance], ['pcb.placement', null]);
});

test('makeable: a board with no size gives null for it, not NaN', async () => {
  const [f] = await alone('makeable', [], { board: { width: NaN } });
  await is([f], ['fail pcb.makeable']);
  assert.deepEqual([f.values.width, f.values.height], [null, 20]);
});

test("pcb's README lists every code beside its check, and no code the checks don't give", () => {
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const listed = new Set(readme.match(/`pcb\.[a-z.]+`/g).map((c) => c.slice(1, -1)));
  for (const code of seen) assert.ok(listed.has(code), `the README doesn't list ${code}`);
  for (const code of listed) assert.ok(seen.has(code), `the README lists ${code}, which no check here gave`);
});
