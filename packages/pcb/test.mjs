import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from '@rulecad/variables';
import { createRequire } from 'node:module';
const loadRuleSet = (name) => createRequire(import.meta.url)(`@rulecad/rules/${name}.json`); // the published sets, read as they are
import {
  grid,
  keyboard,
  hybridSwitch,
  do35,
  stripModel,
  laneOrder,
  fromKicad,
  render,
  checks,
  fabFiles,
  kicadFiles,
  viaHoleGaps,
  views,
  light,
  part,
  xiao,
  qwiic,
  jstph,
  shape,
  parts,
  solids,
  outputs,
  fromKicadPcb,
  clone,
  sameCircuit,
  learnPlacement,
  arrange,
  placementChecks,
  padsOnBoard,
  withFootprint,
  addPins,
  moveGroup,
  wrlMesh,
  stepBounds,
  partModels,
  pinHeaders,
  mount,
  holes,
} from '@rulecad/pcb';
const r4 = (n) => Math.round(n * 1e4) / 1e4;
import { layerChanges, routeInput, neckDown, slideClear, arrowPath, stubChains } from './circuit.mjs';
import { smoothCircuit } from '@rulecad/smooth';
import {
  kicadNets,
  patchKicadPcb,
  kicadProject,
  kicadCli,
  kicadFab,
  drillMismatches,
  needsKicadFab,
} from './kicad.mjs';

// A board's values as a design gets them: the published rule sets and the board's own variables
const values = (variables) =>
  resolve(
    {
      uses: ['mx', 'pico', 'sod123', 'm2', 'jlcpcb'],
      variables: {
        track: { value: 'jlcpcb.track_min * 2.5' },
        clear: { value: 'jlcpcb.gap_min * 2.5' },
        thickness: { value: 'jlcpcb.thickness' },
        margin: { value: 5 },
        mcu_gap: { value: 2 },
        mcu_side: { value: 'left', choice: ['left', 'right'] },
        mcu_row: { value: 0 },
        mount_holes: { value: 1 },
        ...variables,
      },
    },
    { load: loadRuleSet },
  ).values;
const build = async (v, rows, cols) => {
  const { board, matrix } = keyboard(v, grid(rows, cols, v.mx.pitch));
  return { json: await render(board), matrix };
};
const failures = (found) => found.filter((f) => f.level === 'fail').map((f) => f.text);
// A finding by its level and code, holding these values: how a test asks for a verdict, never by the words (#502)
const finds = (found, level, code, want = {}) =>
  found.some(
    (f) =>
      f.level === level &&
      f.code === code &&
      Object.entries(want).every(([k, x]) => JSON.stringify(f.values?.[k]) === JSON.stringify(x)),
  );
// The findings, for a failure's message
const listed = (found) => found.map((f) => `${f.level} ${f.code}: ${f.text}`).join('\n');

test('a keyboard board with no framework: every track drawn by rule, the checks pass, the fab files and drawings come out', async () => {
  const v = values({ controller: { value: 'beside', choice: ['beside', 'under'] } });
  const { json, matrix } = await build(v, 3, 3);
  assert.deepEqual(failures(await checks(json, v, matrix)), []);
  const count = (t) => json.filter((e) => e.type === t).length;
  assert.equal(count('pcb_trace'), count('source_trace'), 'every connection has a track');
  assert.equal(count('pcb_via'), 0, 'drawn by rule: no vias');
  const fab = await fabFiles(json, 'pad');
  for (const f of ['pad.GTL', 'pad.GBL', 'pad.GKO', 'pad-PTH.DRL', 'pad-bom.csv', 'pad-cpl.csv'])
    assert.ok(fab[f]?.length > 50, f);
  assert.match(fab['pad-bom.csv'], /"1N4148W","D1,D2,D3,D4,D5,D6,D7,D8,D9","SOD-123"/);
  const kicad = await kicadFiles(json, 'pad');
  assert.match(kicad['pad.kicad_pcb'], /^\(kicad_pcb/);
  const drawn = await views(json);
  assert.ok(
    drawn.every(([, svg]) => svg.startsWith('<svg')),
    'board and schematic drawings',
  );
});

test("the Pico beside the keys, every size from one key up: the lanes to its pins never cross (nearest first to whichever covers no other's pin), rows and columns on lanes of their own, the Pico out far enough for them", async () => {
  const v = values({ controller: { value: 'beside', choice: ['beside', 'under'] } });
  for (const [r, c] of [
    [1, 1],
    [1, 3],
    [2, 2],
    [2, 3],
    [5, 6],
    [2, 6],
    [6, 2],
  ]) {
    const { json, matrix } = await build(v, r, c);
    assert.deepEqual(failures(await checks(json, v, matrix)), [], `${r} × ${c}`);
  }
  // laneOrder on its own: a lane may be nearest only if its run covers none of the others' pins
  assert.deepEqual(
    laneOrder([
      { id: 'a', from: 0, to: 10 },
      { id: 'b', from: 0, to: 5 },
      { id: 'c', from: 0, to: 2 },
    ]),
    { c: 0, b: 1, a: 2 },
    'runs up: the shortest nearest',
  );
  assert.deepEqual(
    laneOrder([
      { id: 'a', from: 0, to: -10 },
      { id: 'b', from: 0, to: -5 },
    ]),
    { b: 0, a: 1 },
    'runs down the same',
  );
  assert.deepEqual(
    laneOrder([
      { id: 'top', from: 10, to: 0 },
      { id: 'low', from: 5, to: -20 },
    ]),
    { top: 0, low: 1 },
    "a run that covers the other's pin goes further out",
  );
});

test("the fab's sizes are measured from the board: a via's hole, pad and ring, a plated hole's ring, silkscreen lines and text", async () => {
  const v = values({ controller: { value: 'beside', choice: ['beside', 'under'] } });
  const { json, matrix } = await build(v, 2, 2);
  const clean = await checks(json, v, matrix);
  assert.ok(finds(clean, 'pass', 'pcb.ring') && finds(clean, 'pass', 'pcb.silkscreen'), listed(clean));
  const via = (hole, pad) => ({
    type: 'pcb_via',
    pcb_via_id: 'via_test',
    x: 0,
    y: 0,
    hole_diameter: hole,
    outer_diameter: pad,
    layers: ['top', 'bottom'],
    from_layer: 'top',
    to_layer: 'bottom',
  });
  assert.ok(
    finds(await checks([...json, via(0.2, 0.25)], v, matrix), 'fail', 'pcb.ring', { vias: 1, ring: 0.025 }),
    "a via's pad under 0.1 mm wider than its hole",
  );
  assert.ok(
    finds(await checks([...json, via(0.2, 0.3)], v, matrix), 'warn', 'pcb.ring', { vias: 1, ring: 0.05 }),
    "tscircuit's own via, 0.2 in 0.3: fine, with a word",
  );
  assert.ok(finds(await checks([...json, via(0.3, 0.7)], v, matrix), 'pass', 'pcb.ring'), 'a common 0.3 in 0.7 via');
  // a chip's thermal via, a plated hole in its exposed pad (the same pin): a via's figures, not a plated hole's
  const pad = {
    type: 'pcb_smtpad',
    pcb_smtpad_id: 'ep',
    pcb_component_id: 'chip',
    port_hints: ['57'],
    shape: 'rect',
    x: 50,
    y: 50,
    width: 3,
    height: 3,
    layer: 'top',
  };
  const thermal = {
    type: 'pcb_plated_hole',
    pcb_plated_hole_id: 'tv',
    pcb_component_id: 'chip',
    port_hints: ['unnamed_platedhole1', 'pin57'],
    shape: 'circle',
    x: 50,
    y: 50,
    outer_diameter: 0.6,
    hole_diameter: 0.35,
    layers: ['top', 'bottom'],
  };
  assert.ok(
    !finds(await checks([...json, pad, thermal], v, matrix), 'fail', 'pcb.ring'),
    'a 0.125 mm ring in a pad: fine for a via',
  );
  assert.ok(
    finds(
      await checks([...json, { ...thermal, port_hints: ['unnamed_platedhole1', 'pin9'] }], v, matrix),
      'fail',
      'pcb.ring',
      { vias: 0, ring: 0.125 },
    ),
    "the same hole for a pin of its own: a plated hole's figures",
  );
  assert.ok(
    finds(await checks([...json, via(0.1, 0.8)], v, matrix), 'fail', 'pcb.via.size', { hole: 0.1, via_hole: 0.15 }),
    'a hole too small to drill',
  );
  const text = {
    type: 'pcb_silkscreen_text',
    pcb_silkscreen_text_id: 'silk_test',
    anchor_alignment: 'center',
    anchor_position: { x: 0, y: 0 },
    font: 'tscircuit2024',
    font_size: 0.5,
    layer: 'top',
    text: 'tiny',
    ccw_rotation: 0,
  };
  assert.ok(
    finds(await checks([...json, text], v, matrix), 'fail', 'pcb.silkscreen', { texts: 1, text: 0.5, silk_text: 1 }),
    "text the fab can't print",
  );
  const bars = json.filter((e) => e.type === 'pcb_silkscreen_rect');
  assert.ok(
    bars.length && bars.every((e) => e.stroke_width >= v.jlcpcb.silk_line && e.is_filled),
    "the keyboard's own bars are solid, stroked as wide as they are",
  );
});

test("mount: a board's mounting hole named by its thread and sized from the thread's rule set, as the fab drills it; the keyboard's corners are mount('M2')", async () => {
  const m2 = loadRuleSet('m2').rules,
    m3 = loadRuleSet('m3').rules;
  // each fit is the set's figure as it stands: nothing added for a printer (the fab drills it)
  assert.deepEqual(mount('M2', 1, 2), { x: 1, y: 2, d: m2.clearance.value, thread: 'M2', fit: 'clearance' });
  assert.equal(mount('M2', 0, 0).d, 2.4);
  assert.equal(mount('M2', 0, 0, { fit: 'close' }).d, m2.clearance_close.value);
  assert.equal(mount('M2', 0, 0, { fit: 'loose' }).d, m2.clearance_loose.value);
  assert.equal(mount('M3', 0, 0).d, m3.clearance.value);
  assert.equal(mount('m2.5', 0, 0).thread, 'M2.5', 'a thread as fixings reads it');
  // a hole the board's maker gives, held to pass the thread, and the router's keepout
  assert.deepEqual(mount('M2', 3, 4, { d: 2.1, keepout: 1.5 }), {
    x: 3,
    y: 4,
    d: 2.1,
    keepout: 1.5,
    thread: 'M2',
    fit: 'given',
  });
  // the figures a design reads (v.m2) first, then a workspace's own set, then the kit's
  assert.equal(mount('M2', 0, 0, { set: { thread: 'M2', clearance: 2.5 } }).d, 2.5);
  const own = { m2: { name: 'm2', rules: { ...m2, clearance: { ...m2.clearance, value: 2.3 } } } };
  assert.equal(mount('M2', 0, 0, { sets: own }).d, 2.3);
  // refused by name, with what would do
  for (const [f, re] of [
    [() => mount('M7', 0, 0), /mountHole: no thread "M7"\. There are: M1\.6, M2/],
    [() => mount('M2x6 cap', 0, 0), /name the thread alone \('M2'\)/],
    [() => mount('M2', '5', 0), /x is a number, in mm/],
    [() => mount('M2', 0, 0, { fit: 'tight' }), /fit is clearance, close, loose \(got "tight"\)/],
    [
      () => mount('M2', 0, 0, { d: 1.9 }),
      /a 1\.9 mm hole is no wider than M2's 2 mm thread \(m2\.major_diameter\): the screw would not pass\. M2's clearance hole is 2\.4 mm/,
    ],
    [() => mount('M2', 0, 0, { keepout: -1 }), /keepout is a radius above 0/],
    [() => mount('M2', 0, 0, { size: 2 }), /no option "size" \(there are fit, d, keepout, set, sets\)/],
    [
      () => mount('M2', 0, 0, { set: { thread: 'M3', clearance: 3.4 } }),
      /set is "M3"'s figures, and the hole is for M2/,
    ],
  ])
    assert.throws(f, re);
  // The keyboard's corner holes: M2 clearance holes from v.m2, and the board drilled as before (2.4 mm, no thread in the circuit)
  const v = values({ controller: { value: 'beside', choice: ['beside', 'under'] } }),
    { board } = keyboard(v, grid(2, 2, v.mx.pitch));
  assert.equal(board.holes.length, 4);
  for (const h of board.holes) assert.deepEqual([h.d, h.thread, h.fit], [2.4, 'M2', 'clearance']);
  const json = await render(board);
  assert.deepEqual(
    holes(json).map((h) => h.d),
    [2.4, 2.4, 2.4, 2.4],
  );
  assert.ok(
    json.filter((e) => e.type === 'pcb_hole').every((e) => !('thread' in e) && !('fit' in e)),
    'the circuit holds only what the fab drills',
  );
  assert.equal(
    keyboard({ ...v, m2: { ...v.m2, clearance: 2.6 } }, grid(2, 2, v.mx.pitch)).board.holes[0].d,
    2.6,
    "the design's own m2 figures",
  );
});

test("tracks and gaps measured from the board as drawn; a board that can't be made is refused or failed", async () => {
  const v = values({ controller: { value: 'beside', choice: ['beside', 'under'] } });
  const { board: kb, matrix } = keyboard(v, grid(2, 2, v.mx.pitch));
  const said = async (b, vv = v) => checks(await render(b), vv, matrix);
  const found = await said(kb);
  assert.ok(
    finds(found, 'pass', 'pcb.tracks', { width: 0.25 }) &&
      found.find((f) => f.code === 'pcb.tracks').values.gap >= v.jlcpcb.gap_min,
    listed(found),
  );
  // Tracks drawn thinner than the fab makes, whatever the design's variables say
  const thin = { ...kb, traces: kb.traces.map((t, i) => (i === 0 ? { ...t, width: 0.05 } : t)) };
  assert.ok(finds(await said(thin, { ...v, track: 0.5 }), 'fail', 'pcb.tracks', { width: 0.05, track_min: 0.1 }));
  // Two parts of one name, a hole through the edge (the hole's name and how far it breaks through: the words are what
  // is tested)
  const odd = { ...kb, holes: [...kb.holes, { x: kb.center.x + kb.width / 2, y: kb.center.y, d: 2 }] };
  const unmade = (await said(odd)).find((f) => f.code === 'pcb.makeable');
  assert.equal(unmade?.level, 'fail');
  assert.deepEqual(unmade.values.edge_holes, 1);
  assert.match(unmade.text, /mounting hole \d+ \(2 mm\) breaks through the board's edge by 1 mm at /);
  // A pin in two nets: refused as the board is built
  const pins = [
    { name: 'R1', ftype: 'simple_resistor', footprint: '0603', x: 0, y: 0, layer: 'top' },
    { name: 'R2', ftype: 'simple_resistor', footprint: '0603', x: 4, y: 0, layer: 'top' },
  ];
  await assert.rejects(
    render({
      center: { x: 2, y: 0 },
      width: 12,
      height: 8,
      thickness: 1.6,
      parts: pins,
      nets: { A: ['R1.pin1', 'R2.pin1'], B: ['R1.pin1', 'R2.pin2'] },
      traces: [],
      silk: [],
    }),
    /R1\.pin1 is in two nets, A and B/,
  );
});

test("fromKicad: unplated holes kept, an oval pad oval, a slot kept with it, and text that isn't a footprint refused", () => {
  const mod = `(footprint "Test" (layer "F.Cu")
  (pad "" np_thru_hole circle (at 0 0) (size 1.7 1.7) (drill 1.7) (layers "*.Cu" "*.Mask"))
  (pad "1" thru_hole oval (at 2.5 0) (size 1.2 2.4) (drill oval 0.8 1.8) (layers "*.Cu" "*.Mask"))
  (pad "2" thru_hole circle (at -2.5 0) (size 1.6 1.6) (drill 0.9) (layers "*.Cu" "*.Mask"))
  (pad "3" smd rect (at 0 3 90) (size 1 2) (layers "F.Cu"))
  (fp_line (start -4 -4) (end 4 4) (layer "F.CrtYd"))
)`;
  const f = fromKicad(mod);
  assert.deepEqual(f.holes, [{ x: 0, y: 0, d: 1.7 }]);
  assert.deepEqual(
    f.pads.find((p) => p.pin === '1'),
    { pin: '1', x: 2.5, y: 0, hole: 0.8, outer: 2.4, rect: { w: 1.2, h: 2.4, offset: [0, 0], slot: [0.8, 1.8] } },
  );
  assert.deepEqual(
    f.pads.find((p) => p.pin === '3'),
    { pin: '3', smd: true, x: 0, y: -3, w: 2, h: 1 },
  );
  assert.deepEqual(f.courtyard, { w: 8, h: 8 });
  assert.throws(() => fromKicad('hello'), /not a KiCad footprint/);
  assert.throws(() => fromKicad('(footprint "Empty" (layer "F.Cu"))'), /has no pads/);
});

test('the fab files read back: every pad and hole flashed or drilled where the board has it', async () => {
  const v = values({ controller: { value: 'beside', choice: ['beside', 'under'] } });
  const { board } = keyboard(v, grid(2, 2, v.mx.pitch)),
    json = await render(board),
    fab = await fabFiles(json, 'pad');
  // Excellon: the tools, then X…Y… lines under each; the plated file has every plated hole, the unplated every other
  const holesIn = (text) => {
    const unit = /METRIC|M71/.test(text) ? 1 : 25.4,
      tools = {};
    let tool = null;
    const out = [];
    for (const line of text.split(/\r?\n/)) {
      let m;
      if ((m = line.match(/^T(\d+)C([\d.]+)/))) tools[m[1]] = Number(m[2]) * unit;
      else if ((m = line.match(/^T(\d+)$/))) tool = m[1];
      else if ((m = line.match(/^X([-\d.]+)Y([-\d.]+)/)))
        out.push({ x: Number(m[1]) * unit, y: Number(m[2]) * unit, d: tools[tool] });
    }
    return out;
  };
  const plated = holesIn(fab['pad-PTH.DRL']),
    want = json.filter((e) => e.type === 'pcb_plated_hole' || e.type === 'pcb_via');
  assert.equal(plated.length, want.length, 'every plated hole drilled');
  // signed places, so a drill file mirrored in y fails (the board isn't the same mirrored: some hole has no twin)
  const at = (p, x, y) => Math.abs(p.x - x) < 0.01 && Math.abs(p.y - y) < 0.01;
  assert.ok(
    want.some((h) => !want.some((q) => at(q, h.x, -h.y))),
    'the board is not symmetric in y, so a mirror would show',
  );
  for (const h of want)
    assert.ok(
      plated.some((p) => at(p, h.x, h.y) && Math.abs(p.d - h.hole_diameter) < 0.01),
      `a hole at ${h.x}, ${h.y}`,
    );
  // Gerber: a flash (D03) for every pad on the front copper
  const flashes = (fab['pad.GTL'].match(/D03\*/g) || []).length,
    front = json.filter((e) => e.type === 'pcb_plated_hole' || (e.type === 'pcb_smtpad' && e.layer === 'top')).length;
  assert.ok(flashes >= front, `${flashes} flashes for ${front} pads`);
});

test("a keyboard's Pico is held inside the board's edge by its body, beyond its pins", async () => {
  const v = values({ controller: { value: 'beside', choice: ['beside', 'under'] }, mount_holes: { value: 0 } }),
    { board: kb } = keyboard(v, grid(2, 2, v.mx.pitch)),
    pico = kb.parts.find((p) => p.name === 'U1');
  // (the Pico is 51 mm long, and its end pins' copper 49.96 mm from end to end: a board 50.6 mm deep round it)
  const json = await render({ ...kb, center: { ...kb.center, y: pico.y }, height: 50.6 });
  const drc = (await checks(json, v)).filter((f) => f.code.startsWith('pcb.drc'));
  assert.deepEqual(drc.map((f) => f.code), ['pcb.drc']); // prettier-ignore
  assert.match(drc[0].text, /^1 design-rule errors: Component U1 extends outside board boundaries by 0\.2mm/);
});

const node22 = Number(process.versions.node.split('.')[0]) >= 22;
test(
  'the Pico under the board: its connections autorouted around the drawn tracks, cleanly',
  { skip: !node22 && 'the autorouter needs Node 22' },
  async () => {
    const v = values({
      controller: { value: 'under', choice: ['beside', 'under'] },
      margin: { value: -2 },
      mount_holes: { value: 0 },
    });
    const { json, matrix } = await build(v, 4, 6);
    assert.deepEqual(failures(await checks(json, v, matrix)), []);
    const routed = json.filter((e) => e.type === 'pcb_trace').length;
    assert.equal(routed, json.filter((e) => e.type === 'source_trace').length, 'every connection is routed');
    for (const via of json.filter((e) => e.type === 'pcb_via'))
      assert.ok(
        json.some((t) => t.pcb_trace_id === via.pcb_trace_id && t.type === 'pcb_trace'),
        'each via belongs to a track',
      );
  },
);

test(
  'below Node 22, routing says what pcb needs instead of failing inside the router',
  { skip: node22 && 'Node 22 or newer' },
  async () => {
    const v = values({
      controller: { value: 'under', choice: ['beside', 'under'] },
      margin: { value: -2 },
      mount_holes: { value: 0 },
    });
    await assert.rejects(build(v, 4, 6), /needs Node 24 or newer, which @rulecad\/pcb asks for/);
  },
);

// ---------- any board ----------
const node = (uses, variables = {}) => resolve({ uses, variables }, { load: loadRuleSet }).values;
const board = (parts, more = {}) => ({
  center: { x: 0, y: 0 },
  width: 60,
  height: 40,
  thickness: 1.6,
  parts,
  traces: [],
  silk: [],
  track: 0.3,
  ...more,
});
const near = (a, b) => Math.abs(a - b) < 1e-9;
const padsOf = (json, name) => {
  const comp = json.find((e) => e.type === 'source_component' && e.name === name),
    pc = json.find((e) => e.type === 'pcb_component' && e.source_component_id === comp.source_component_id);
  return json.filter(
    (e) => (e.type === 'pcb_smtpad' || e.type === 'pcb_plated_hole') && e.pcb_component_id === pc.pcb_component_id,
  );
};

test('parts turn in quarter turns: pads move and their sides swap, exactly; other angles say what they need', async () => {
  const json = await render(board([part('J1', 'jst4_sh', 10, 0, { rotation: 90 })]));
  const pin1 = padsOf(json, 'J1').find((e) => e.port_hints[0] === '1'); // (-1.5, -1.325) in the footprint
  assert.ok(near(pin1.x, 10 + 1.325) && near(pin1.y, -1.5), `pin 1 at ${pin1.x}, ${pin1.y}`);
  assert.deepEqual([pin1.width, pin1.height], [1.55, 0.6]);
  assert.equal(json.find((e) => e.type === 'pcb_component').rotation, 90);
  await assert.rejects(render(board([part('J1', 'jst4_sh', 0, 0, { rotation: 45 })])), /0, 90, 180 or 270/);
});

test('through-hole footprints and any footprint on any part, with pins named by label or number', async () => {
  const json = await render(board([part('J1', 'pinrow4', 0, 0, { labels: { pin1: 'GND', pin2: 'VCC' } })]));
  assert.equal(padsOf(json, 'J1').filter((e) => e.type === 'pcb_plated_hole').length, 4);
  const names = json.filter((e) => e.type === 'source_port').map((e) => e.name);
  assert.deepEqual(names, ['GND', 'VCC', 'pin3', 'pin4']);
});

test('a net joins its pins by the shortest links, not in the order written, and labels the schematic with its name', async () => {
  const pins = [-15, 15, 0, 5].map((x, i) => part(`R${i + 1}`, '0603', x, 0));
  const json = await render(board(pins, { nets: { SIG: ['R1.1', 'R2.1', 'R3.1', 'R4.1'] }, autoroute: true }), {
    route: async () => ({ traces: [] }),
  });
  const links = json.filter((e) => e.type === 'source_trace').map((e) => e.display_name);
  assert.equal(links.length, 3);
  assert.ok(!links.some((l) => l.includes('R1') && l.includes('R2')), 'never the long way from one end to the other');
  assert.ok(json.some((e) => e.type === 'schematic_net_label' && e.text === 'SIG'));
  await assert.rejects(render(board(pins, { nets: { SIG: ['R1'] }, autoroute: true })), /part and a pin, like U1.GND/);
});

test(
  'parts from rule sets: a XIAO, two Qwiic sockets (one turned), a JST PH socket and a diode, joined by nets',
  { skip: !node22 && 'the autorouter needs Node 22' },
  async () => {
    const v = node(['xiao', 'qwiic', 'jstph', 'jlcpcb']);
    const parts = [
      xiao('U1', -12, 0, v.xiao),
      qwiic('J1', 6, 8, v.qwiic),
      qwiic('J2', 15, -2, v.qwiic, { rotation: 270 }), // plug in from the right edge
      jstph('J3', 4, -7, v.jstph, { labels: { pin1: 'BAT', pin2: 'BATGND' } }),
      {
        name: 'D1',
        ftype: 'simple_diode',
        footprint: 'sod123',
        mpn: 'B5819W',
        x: 4,
        y: -2,
        layer: 'top',
        sch: { x: 2, y: -1 },
      },
    ];
    const nets = {
      GND: ['U1.GND', 'J1.GND', 'J2.GND', 'J3.BATGND'],
      '3V3': ['U1.3V3', 'J1.3V3', 'J2.3V3'],
      SDA: ['U1.D4', 'J1.SDA', 'J2.SDA'],
      SCL: ['U1.D5', 'J1.SCL', 'J2.SCL'],
      VBAT: ['J3.BAT', 'D1.anode'],
      VIN: ['D1.cathode', 'U1.5V'],
    };
    const json = await render(
      board(parts, { width: 44, height: 28, center: { x: -1, y: 0 }, nets, autoroute: true, track: 0.3 }),
    );
    assert.deepEqual(failures(await checks(json, { jlcpcb: v.jlcpcb, track: 0.3, clear: 0.25 })), []);
    const count = (t) => json.filter((e) => e.type === t).length;
    assert.equal(count('source_trace'), 3 + 2 + 2 + 2 + 1 + 1, 'each net joined by one fewer link than it has pins');
    assert.equal(count('pcb_trace'), count('source_trace'), 'every link routed');
    const bom = (await fabFiles(json, 'node'))['node-bom.csv'];
    assert.match(bom, /JST SM04B-SRSS-TB/);
    assert.match(
      bom,
      /"Seeed Studio XIAO","U1","Seeed Studio XIAO, 0.1 in header pins"/,
      'its own package, not a Pico guessed from the letter U',
    );
    assert.match(bom, /"B5819W","D1","sod123"/);
  },
);

test('drawings for links are lighter and look the same: coordinates rounded, labels and elements kept', () => {
  const svg =
    '<svg width="800"><path class="t" d="M 21.310602024507205 570.6446457112413 L 1.5 2" data-type="pcb_trace" data-pcb-layer="top"/><style></style><text x="10.123456">0.30000000000000004 mm</text></svg>';
  assert.equal(
    light(svg),
    '<svg width="800"><path class="t" d="M 21.31 570.64 L 1.5 2" data-pcb-layer="top"/><text x="10.12">0.30000000000000004 mm</text></svg>',
  );
});

test(
  'a shaped board: a round one routes inside its outline, mills to its shape, and tells a case where its parts are',
  { skip: !node22 && 'the autorouter needs Node 22' },
  async () => {
    const outline = shape.circle(30, { segments: 48 });
    const json = await render({
      outline,
      thickness: 1.6,
      track: 0.3,
      autoroute: true,
      parts: [part('R1', '0603', -6, 0), part('R2', '0603', 6, 0)],
      nets: { A: ['R1.1', 'R2.1'], B: ['R1.2', 'R2.2'] },
    });
    const b = json.find((e) => e.type === 'pcb_board');
    assert.equal(b.outline.length, 48);
    assert.ok(Math.abs(b.width - 30) < 1e-9 && Math.abs(b.center.x) < 1e-9, 'centre and size from the outline');
    const found = await checks(json, { jlcpcb: values({}).jlcpcb, track: 0.3 });
    assert.deepEqual(failures(found), []);
    assert.ok(finds(found, 'pass', 'pcb.outline', { points: 48 }), 'pads inside');
    assert.equal(json.filter((e) => e.type === 'pcb_trace').length, 2, 'both nets routed');
    assert.match((await fabFiles(json, 'disc'))['disc.GKO'], /X/, 'an edge cut');
    assert.equal(outputs(json).board_outline.length, 48);
    assert.deepEqual(Object.keys(parts(json)).sort(), ['R1', 'R2']);
    assert.ok(Math.abs(parts(json).R2.x - 6) < 1e-9);
    const { board } = solids(json, { thickness: 1.6 });
    assert.ok(board.polygons.length > 48, 'a round solid');
  },
);

test('board shapes: rounded and bevelled outlines keep their size', () => {
  const r = shape.rounded(40, 20, 4),
    w = Math.max(...r.map((p) => p.x)) - Math.min(...r.map((p) => p.x));
  assert.ok(Math.abs(w - 40) < 1e-9 && r.length === 36);
  assert.equal(shape.bevelled(40, 20, 3, { at: [1, 2] })[0].x, -16);
});

// ---------- clones: a board from KiCad ----------
// A small KiCad 6 board, written by hand for these tests: 20 × 10 mm; R1 turned 90° on top, R2 and R3 on the back (R3
// turned 90°), R4 at 45°, a header J1 with a castellated pad and an oval one (its hole off-centre), a mounting hole, and
// net B filled on the back. In KiCad's frame y is down; the expected places below are worked out by hand from it.
const KICAD = `(kicad_pcb (version 20211014) (generator pcbnew)
  (general (thickness 1.2))
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
  (net 0 "") (net 1 "A") (net 2 "B") (net 3 "C")
  (footprint "R:R_0402" (layer "F.Cu") (at 5 5 90) (property "Reference" "R1") (property "Value" "10k") (property "LCSC" "C25744")
    (pad "1" smd roundrect (at -0.5 0 90) (size 0.6 0.5) (layers "F.Cu" "F.Paste" "F.Mask") (net 1 "A"))
    (pad "2" smd roundrect (at 0.5 0 90) (size 0.6 0.5) (layers "F.Cu" "F.Paste" "F.Mask") (net 2 "B")))
  (footprint "R:R_0402" (layer "B.Cu") (at 15 5) (property "Reference" "R2")
    (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "B.Cu") (net 2 "B"))
    (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "B.Cu") (net 1 "A")))
  (footprint "R:R_0402" (layer "B.Cu") (at 15 8 90) (property "Reference" "R3")
    (pad "1" smd rect (at -0.5 0 90) (size 0.6 0.5) (layers "B.Cu") (net 2 "B"))
    (pad "2" smd rect (at 0.5 0 90) (size 0.6 0.5) (layers "B.Cu") (net 3 "C")))
  (footprint "R:R_0402" (layer "F.Cu") (at 10 5 45) (property "Reference" "R4")
    (pad "1" smd rect (at -0.5 0 45) (size 0.6 0.5) (layers "F.Cu") (net 2 "B"))
    (pad "2" smd rect (at 0.5 0 45) (size 0.6 0.5) (layers "F.Cu") (net 3 "C")))
  (footprint "J:Pin" (layer "F.Cu") (at 3 9.15) (fp_text reference "J1" (at 0 0) (layer "F.SilkS"))
    (pad "1" thru_hole circle (at 0 0.85) (size 1.7 1.7) (drill 1) (property pad_prop_castellated) (layers *.Cu *.Mask) (net 1 "A"))
    (pad "1" thru_hole oval (at 0 -0.55) (size 1.7 3) (drill 1 (offset 0 0.7)) (layers *.Cu *.Mask) (net 1 "A")))
  (footprint "H:Hole" (layer "F.Cu") (at 10 2) (property "Reference" "H1")
    (pad "" np_thru_hole circle (at 0 0) (size 2 2) (drill 2) (layers *.Cu)))
  (gr_line (start 0 0) (end 20 0) (layer "Edge.Cuts") (width 0.1))
  (gr_line (start 20 0) (end 20 10) (layer "Edge.Cuts") (width 0.1))
  (gr_line (start 0 10) (end 20 10) (layer "Edge.Cuts") (width 0.1))
  (gr_line (start 0 10) (end 0 0) (layer "Edge.Cuts") (width 0.1))
  (segment (start 4.5 5) (end 10 5) (width 0.2) (layer "F.Cu") (net 1))
  (zone (net 2) (net_name "B") (layer "B.Cu") (hatch edge 0.5))
)`;
const stub = { route: async () => ({ traces: [] }) }; // the board without its tracks: the circuit, not the routing

test('a KiCad board read as a circuit: parts where the source put them, nets, planes, outline and holes', () => {
  const c = fromKicadPcb(KICAD);
  assert.deepEqual([c.layers, c.width, c.height, c.thickness], [2, 20, 10, 1.2]);
  assert.equal(c.outline.length, 4);
  assert.ok(
    c.outline.reduce((s, p, i) => {
      const q = c.outline[(i + 1) % 4];
      return s + p.x * q.y - q.x * p.y;
    }, 0) > 0,
    'counter-clockwise',
  );
  assert.deepEqual(
    c.parts.map((p) => p.ref),
    ['R1', 'R2', 'R3', 'R4', 'J1'],
    'a part with no pads (the hole) is left out',
  );
  assert.deepEqual(c.nets, { A: ['R1.1', 'R2.2', 'J1.1'], B: ['R1.2', 'R2.1', 'R3.1', 'R4.1'], C: ['R3.2', 'R4.2'] });
  assert.deepEqual(c.planes, { B: ['B.Cu'] });
  assert.deepEqual(c.holes, [{ x: 0, y: 3, d: 2 }], 'centred on the outline, y up');
  const r1 = c.parts[0],
    j1 = c.parts.at(-1);
  assert.deepEqual([r1.x, r1.y, r1.rotation, r1.layer, r1.value, r1.lcsc], [-5, 0, 90, 'top', '10k', 'C25744']);
  assert.deepEqual(
    [c.parts[2].rotation, c.parts[2].layer],
    [270, 'bottom'],
    'a part on the back turns the other way, seen from its side',
  );
  assert.equal(j1.pads[0].castellated, true);
  // KiCad drills at the pad's place, (0, -0.55) down the page, and moves its copper 0.7 further down: the hole is 0.7 up from the copper's centre
  assert.deepEqual([j1.pads[1].x, j1.pads[1].y, j1.pads[1].hole_offset], [0, -0.15, [0, 0.7]]);
  assert.equal(r4(j1.pads[1].y + j1.pads[1].hole_offset[1]), 0.55, 'the hole where KiCad puts the pad');
  assert.deepEqual([c.source.tracks, c.source.vias], [1, 0]);
  assert.throws(() => fromKicadPcb('(kicad_pcb (version 4) (module "x"))'), /KiCad 6 or later/);
  assert.throws(() => fromKicadPcb('(kicad_pcb (footprint "x"'), /never closed/);
});

test('a clone puts every pad where the source has it: turned, on the back, at 45°', async () => {
  const c = fromKicadPcb(KICAD),
    k = clone(c);
  const json = await render(
    { outline: k.outline, thickness: 1.2, track: 0.2, autoroute: true, parts: k.parts, nets: k.nets, holes: k.holes },
    stub,
  );
  const comp = new Map(json.filter((e) => e.type === 'source_component').map((e) => [e.source_component_id, e.name]));
  const port = new Map(
    json
      .filter((e) => e.type === 'source_port')
      .map((e) => [e.source_port_id, `${comp.get(e.source_component_id)}.${e.name}`]),
  );
  const pcbPort = new Map(
    json.filter((e) => e.type === 'pcb_port').map((e) => [e.pcb_port_id, port.get(e.source_port_id)]),
  );
  const pad = (name) => json.find((e) => e.type === 'pcb_smtpad' && pcbPort.get(e.pcb_port_id) === name);
  // KiCad: R1 at (5, 5) turned 90°, its pad 1 at (-0.5, 0) -> (5, 5.5) on the board; centred and y up: (-5, -0.5)
  const at = (name) => {
    const p = pad(name);
    return p.points
      ? [p.points.reduce((s, q) => s + q.x, 0) / 4, p.points.reduce((s, q) => s + q.y, 0) / 4]
      : [p.x, p.y];
  };
  const is = (name, x, y) => {
    const [px, py] = at(name);
    assert.ok(Math.abs(px - x) < 1e-4 && Math.abs(py - y) < 1e-4, `${name} at ${px}, ${py}: expected ${x}, ${y}`);
  };
  is('R1.pin1', -5, -0.5);
  assert.deepEqual([pad('R1.pin1').width, pad('R1.pin1').height], [0.5, 0.6], 'turned a quarter: sides swapped');
  is('R2.pin1', 4.5, 0); // on the back at (15, 5): pad 1 at (14.5, 5)
  is('R3.pin1', 5, -3.5); // on the back at (15, 8), turned 90°: pad 1 at (15, 8.5)
  is('R4.pin1', -Math.SQRT1_2 / 2, -Math.SQRT1_2 / 2); // at (10, 5), 45°: pad 1 at (9.646, 5.354)
  assert.equal(pad('R2.pin1').layer, 'bottom');
  assert.deepEqual(
    sameCircuit(json, c).map((f) => f.level),
    ['pass'],
  );
  assert.deepEqual(
    k.notes.map((n) => n.split(' ').slice(0, 3).join(' ')),
    ['surface pads with', 'castellated pads on'], // (the source's pads are on F.Cu alone: no paste)
    'B is filled on an outer layer only: still routed',
  );
  assert.deepEqual(Object.keys(clone(c, { planes: ['B'] }).nets), ['A', 'C']);
});

test('sameCircuit: a board that joins other pins than the source says which', async () => {
  const c = fromKicadPcb(KICAD),
    k = clone(c);
  const board = (nets) =>
    render(
      { outline: k.outline, thickness: 1.2, track: 0.2, autoroute: true, parts: k.parts, nets, holes: k.holes },
      stub,
    );
  const moved = await board({ ...k.nets, A: k.nets.A.slice(0, 2), C: [...k.nets.C, 'J1.pin1'] }); // J1's pad moved from A to C
  const found = sameCircuit(moved, c);
  assert.match(found.find((f) => f.code === 'pcb.circuit.extra')?.text ?? '', /J1\.pin1 in C/, 'the pin, named');
  assert.ok(finds(found, 'fail', 'pcb.circuit.missing') || finds(found, 'fail', 'pcb.circuit.split'), listed(found));
  const missing = await board({ ...k.nets, B: k.nets.B.slice(0, 3) }); // R4's pad left out of B
  const split = sameCircuit(missing, c).find((f) => f.code === 'pcb.circuit.split');
  assert.deepEqual([split?.level, split?.values.nets], ['fail', 1]);
  assert.match(split.text, /: B$/, 'the net, named');
});

test('a route that changes layer inside a plated hole becomes two routes; through anything else, an error', () => {
  const hole = { type: 'pcb_plated_hole', x: 0, y: 0, outer_diameter: 1.7 };
  const route = [
    { route_type: 'wire', x: -3, y: 0, width: 0.2, layer: 'bottom' },
    { route_type: 'wire', x: -0.5, y: 0, width: 0.2, layer: 'bottom' },
    {
      route_type: 'through_obstacle',
      start: { x: -0.5, y: 0 },
      end: { x: -0.5, y: 0 },
      from_layer: 'bottom',
      to_layer: 'top',
      width: 0.2,
    },
    { route_type: 'wire', x: 3, y: 0, width: 0.2, layer: 'top' },
  ];
  const pieces = layerChanges(route, [hole]);
  assert.equal(pieces.length, 2);
  assert.deepEqual(
    pieces.map((p) => [p[0].layer, p.at(-1).layer]),
    [
      ['bottom', 'bottom'],
      ['top', 'top'],
    ],
  );
  assert.deepEqual(
    [pieces[0].at(-1).x, pieces[1][0].x],
    [0, 0],
    "both taken on to the hole's centre, so they join its copper",
  );
  const corner = route.map((p) =>
    p.route_type === 'through_obstacle' ? { ...p, start: { x: -0.8, y: 0.8 }, end: { x: -0.8, y: 0.8 } } : p,
  );
  assert.equal(
    layerChanges(corner, [hole]).length,
    2,
    "a change marked in the corner of the router's square round the hole counts",
  );
  assert.throws(() => layerChanges(route, [{ ...hole, x: 5 }]), /through a part at \(-0\.50, 0\.00\)/);
  assert.equal(
    layerChanges(route, [{ type: 'pcb_via', x: -0.5, y: 0, outer_diameter: 0.6 }]).length,
    2,
    'a via joins the layers too',
  );
});

test('placement learnt from the source: small parts by the pins they serve, moved with them, checked', () => {
  // U1 a 4-pad chip; C1 decouples its pin 1 (net V, with GND); C2 on pin 3's own net Q, and nearer pin 2 on GND
  const pad = (pin, x, y, net) => ({ pin, x, y, w: 0.5, h: 0.5, angle: 0, smd: true, net });
  const c = {
    nets: { V: ['U1.1', 'C1.1'], Q: ['U1.3', 'C2.1'], GND: ['U1.2', 'C1.2', 'C2.2', 'U1.4'] },
    parts: [
      {
        ref: 'U1',
        x: 0,
        y: 0,
        rotation: 0,
        layer: 'top',
        pads: [pad('1', -1, 1, 'V'), pad('2', -1, -1, 'GND'), pad('3', 1, -1, 'Q'), pad('4', 1, 1, 'GND')],
      },
      { ref: 'C1', x: -1, y: 2.5, rotation: 0, layer: 'top', pads: [pad('1', 0, -0.5, 'V'), pad('2', 0, 0.5, 'GND')] },
      {
        ref: 'C2',
        x: 0,
        y: -2.5,
        rotation: 90,
        layer: 'bottom',
        pads: [pad('1', 0, -0.5, 'Q'), pad('2', 0, 0.5, 'GND')],
      },
    ],
  };
  const rules = learnPlacement(c);
  assert.deepEqual(
    rules.map((r) => [r.part, r.anchor, r.pin, r.net]),
    [
      ['C1', 'U1', '1', 'V'],
      ['C2', 'U1', '3', 'Q'],
    ],
    'by the most particular net, not GND',
  );
  assert.deepEqual([rules[0].source, rules[0].max], [1, 1.5], 'a quarter more, at least 0.5 mm');
  const turned = arrange(c, { U1: { x: 10, y: 0, rotation: 90 } }, rules),
    [u, c1, c2] = turned.parts;
  assert.deepEqual([u.x, u.y, u.rotation], [10, 0, 90]);
  assert.deepEqual([c1.x, c1.y, c1.rotation], [7.5, -1, 90], 'C1 swung round U1 with it');
  assert.deepEqual([c2.x, c2.y, c2.rotation], [12.5, 0, 0], 'on the back: turned the other way, seen from its side');
  assert.deepEqual(
    padsOnBoard(c1).map((q) => [q.bx, q.by]),
    [
      [8, -1],
      [7, -1],
    ],
  );
  assert.deepEqual(
    placementChecks(turned, rules).map((f) => f.level),
    ['pass'],
  );
  const far = placementChecks(arrange(c, { C1: { x: -1, y: 6 } }, rules), rules);
  assert.deepEqual(
    far.map((f) => [f.level, f.code, f.values]),
    [['fail', 'pcb.placement', { part: 'C1', anchor: 'U1', pin: '1', net: 'V', distance: 4.5, max: 1.5, source: 1 }]],
  );
  assert.throws(() => arrange(c, { U9: { x: 0 } }), /no part U9/);
});

test('4 layers: a plane net reaches its inner layer through a via per pad, its copper poured round the others, all checked', async () => {
  const c = fromKicadPcb(KICAD),
    k = clone(c, { layers: 4, planes: ['B'] });
  assert.deepEqual(k.planes, { B: { layer: 'inner1', pins: ['R1.pin2', 'R2.pin1', 'R3.pin1', 'R4.pin1'] } });
  assert.match(k.notes.join(' | '), /planes on inner layers: B on inner1 \(4 pads\)/);
  const json = await render(
    {
      outline: k.outline,
      thickness: 1.2,
      track: 0.2,
      autoroute: true,
      layers: 4,
      planes: k.planes,
      parts: k.parts,
      nets: k.nets,
      holes: k.holes,
    },
    stub,
  );
  const count = (t) => json.filter((e) => e.type === t).length;
  assert.equal(json.find((e) => e.type === 'pcb_board').num_layers, 4);
  assert.equal(count('pcb_via'), 4, 'a via for each SMD pad of B');
  assert.ok(
    json.filter((e) => e.type === 'pcb_via').every((v) => v.layers.length === 4),
    'through every layer',
  );
  const pour = json.filter((e) => e.type === 'pcb_copper_pour');
  assert.ok(pour.length >= 1 && pour.every((p) => p.layer === 'inner1' && p.shape === 'brep'));
  assert.deepEqual(
    sameCircuit(json, c).map((f) => f.level),
    ['pass'],
  );
  const found = await checks(json, {
    jlcpcb: loadRuleSet('jlcpcb').rules
      ? Object.fromEntries(Object.entries(loadRuleSet('jlcpcb').rules).map(([n, r]) => [n, r.value]))
      : {},
    track: 0.2,
  });
  assert.ok(
    finds(found, 'pass', 'pcb.plane', { net: 'B', layer: 'inner1', outside: 0, pads: 4, holes: 4 }),
    listed(found),
  );
  // (a stub route leaves pads unjoined, which KiCad refuses to plot: this is the Gerber writer's own inner layers)
  const fab = await fabFiles(
    json.map((e) => (e.rect_border_radius ? { ...e, rect_border_radius: 0 } : e)),
    'clone',
  );
  assert.ok(fab['clone.G1']?.length > 50, 'the inner layer has its own Gerber');
  assert.throws(() => clone(c, { layers: 2, planes: ['B'] }).planes.B, /Cannot read/, 'on 2 layers, no planes');
  await assert.rejects(
    render(
      {
        outline: k.outline,
        thickness: 1.2,
        track: 0.2,
        autoroute: true,
        planes: k.planes,
        parts: k.parts,
        nets: k.nets,
      },
      stub,
    ),
    /planes need a board of 4 layers/,
  );
});

test("castellated and oval pads: a half hole on the edge, checked by the fab's rules; an oval pad round an off-centre hole", async () => {
  const c = fromKicadPcb(KICAD),
    k = clone(c);
  const json = await render(
    { outline: k.outline, thickness: 1.2, track: 0.2, autoroute: true, parts: k.parts, nets: k.nets, holes: k.holes },
    stub,
  );
  const holes = json.filter((e) => e.type === 'pcb_plated_hole');
  const half = holes.find((e) => e.port_hints.includes('castellated')),
    oval = holes.find((e) => e.shape === 'circular_hole_with_rect_pad');
  assert.deepEqual([half.x, half.y, half.hole_diameter], [-7, -5, 1], 'its centre on the bottom edge');
  assert.equal(
    json.find((e) => e.type === 'pcb_port' && e.pcb_port_id === half.pcb_port_id).y,
    -4.325,
    'tracks join it on its inner side, mid-way across its copper ring',
  );
  assert.deepEqual(
    [oval.rect_pad_width, oval.rect_pad_height, oval.rect_border_radius, oval.hole_offset_x, oval.hole_offset_y],
    [1.7, 3, 0.85, 0, 0.7],
  );
  const jlc = Object.fromEntries(Object.entries(loadRuleSet('jlcpcb').rules).map(([n, r]) => [n, r.value]));
  const found = await checks(json, { jlcpcb: jlc, track: 0.2 });
  assert.ok(finds(found, 'pass', 'pcb.castellated', { holes: 1, drill: 1 }), listed(found));
  assert.ok(!finds(found, 'fail', 'pcb.outline'), 'a half hole is meant to be on the edge');
  assert.ok(!finds(found, 'fail', 'pcb.makeable'), 'nor is it a hole through the edge');
  const small = json.map((e) => (e === half ? { ...e, hole_diameter: 0.5 } : e));
  assert.ok(
    finds(await checks(small, { jlcpcb: jlc, track: 0.2 }), 'fail', 'pcb.castellated', { under: 1, drill_min: 0.6 }),
  );
});

test('reshaping a clone: a part on new pads keeps its nets; a block of parts moves as one; a part keeps its own holes', () => {
  const c = fromKicadPcb(KICAD),
    j1 = c.parts.find((p) => p.ref === 'J1');
  const moved = withFootprint(c, 'J1', [{ pin: '1', x: 0, y: 0, w: 1.7, h: 1.7, hole: 1 }]);
  assert.equal(moved.parts.find((p) => p.ref === 'J1').pads[0].net, 'A', 'the pin keeps its net');
  assert.deepEqual(moved.nets, c.nets);
  assert.throws(() => withFootprint(c, 'J1', [{ pin: '2', x: 0, y: 0, w: 1, h: 1 }]), /missing 1; not on J1: 2/);
  assert.equal(j1.pads.length, 2);
  const g = moveGroup(c, ['R1', 'R2'], { turn: 90, dx: 1, dy: 2 }),
    [r1, r2] = g.parts;
  assert.deepEqual([r1.x, r1.y, r1.rotation], [1, -3, 180], 'R1 at (-5, 0), turned 90: (0, -5), moved (1, 2)');
  assert.deepEqual(
    [r2.x, r2.y, r2.rotation],
    [1, 7, 270],
    'R2 at (5, 0) on the back: to (0, 5), moved; turned the other way',
  );
  assert.throws(() => moveGroup(c, ['R1'], { turn: 45 }), /quarter turns/);
  const pegged = fromKicadPcb(`(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
    (footprint "U:USB" (layer "F.Cu") (at 5 5) (property "Reference" "J9")
      (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu") (net 1 "V")) (pad "" np_thru_hole circle (at 2 1) (size 0.8 0.8) (drill 0.8) (layers *.Cu)))
    (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))`);
  assert.deepEqual(
    [pegged.parts[0].holes, pegged.holes],
    [[{ x: 2, y: -1, d: 0.8 }], []],
    "a socket's pegs go with it",
  );
  assert.deepEqual(clone(pegged).parts[0].holes, [{ x: 2, y: -1, d: 0.8 }]);
});

test("a clone's edge findings that the source has too are said, not failed; new ones fail", async () => {
  // R1's pad 1 is 0.1 mm from the left edge on the source
  const src = fromKicadPcb(`(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
    (footprint "R:R" (layer "F.Cu") (at 0.9 5) (property "Reference" "R1")
      (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "B")))
    (footprint "R:R" (layer "F.Cu") (at 5 5) (property "Reference" "R2")
      (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "B")))
    (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))`);
  const jlc = Object.fromEntries(Object.entries(loadRuleSet('jlcpcb').rules).map(([n, r]) => [n, r.value]));
  const build = async (c) => {
    const k = clone(c);
    return render(
      { outline: k.outline, thickness: 1.6, track: 0.2, autoroute: true, parts: k.parts, nets: k.nets },
      stub,
    );
  };
  const found = async (c) => checks(await build(c), { jlcpcb: jlc, track: 0.2 }, null, { circuit: src, arranged: c });
  // (which pad, and tscircuit's own words for what is wrong with it: the text is what is tested, under a code)
  const naming = (list, code, re) => list.some((f) => f.code === code && re.test(f.text));
  const kept = await found(src);
  assert.ok(naming(kept, 'pcb.inherited', /SMT pad R1\.pin1 violates copper-to-board-edge clearance/), listed(kept));
  assert.ok(
    !kept.some((f) => f.level === 'fail' && /R1\.pin1 violates copper-to-board-edge/.test(f.text)),
    listed(kept),
  );
  const fresh = await found(arrange(src, { R2: { x: 4.4, y: 4.1 } })); // R2 now against the top right corner: new
  assert.ok(naming(fresh, 'pcb.drc', /R2\.pin\d violates copper-to-board-edge clearance/), listed(fresh));
});

test("keeping the source's routing: copper wholly within a moved block comes with it; nothing routes it again", async () => {
  const src =
    fromKicadPcb(`(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (1 "In1.Cu" signal) (2 "In2.Cu" signal) (31 "B.Cu" signal))
    (net 0 "") (net 1 "A") (net 2 "GND") (net 3 "B")
    (footprint "R:R" (layer "F.Cu") (at 3 5) (property "Reference" "R1")
      (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "GND")))
    (footprint "R:R" (layer "F.Cu") (at 3 8) (property "Reference" "R2")
      (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 3 "B")))
    (footprint "R:R" (layer "F.Cu") (at 15 8) (property "Reference" "R3")
      (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 3 "B")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "GND")))
    (segment (start 2.5 5) (end 2.5 8) (width 0.2) (layer "F.Cu") (net 1))
    (segment (start 3.5 5) (end 4.5 5) (width 0.2) (layer "F.Cu") (net 2)) (via (at 4.5 5) (size 0.5) (drill 0.25) (layers "F.Cu" "B.Cu") (net 2))
    (segment (start 3.5 8) (end 14.5 8) (width 0.2) (layer "F.Cu") (net 3))
    (zone (net 2) (net_name "GND") (layer "In1.Cu"))
    (gr_rect (start 0 0) (end 20 12) (layer "Edge.Cuts")))`);
  assert.deepEqual([src.routing.tracks.length, src.routing.vias.length], [3, 1]);
  assert.deepEqual(src.routing.tracks[0], {
    a: { x: -7.5, y: 1 },
    b: { x: -7.5, y: -2 },
    width: 0.2,
    layer: 'top',
    net: 'A',
  });
  const moved = moveGroup(src, ['R1', 'R2'], { turn: 90, dx: 1 }, { keep: true });
  assert.deepEqual(
    moved.kept.islands.map((k) => [k.net, k.pins, k.via]),
    [
      ['A', ['R1.1', 'R2.1'], false],
      ['GND', ['R1.2'], true],
    ],
    'B runs to R3, which stays: left to routing',
  );
  assert.deepEqual(
    moved.kept.tracks.find((g) => g.net === 'A').a,
    { x: 0, y: -7.5 },
    'turned and moved with the block',
  );
  const k = clone(moved, { layers: 4 });
  const json = await render(
    {
      outline: k.outline,
      thickness: 1.6,
      track: 0.2,
      autoroute: true,
      layers: 4,
      planes: k.planes,
      copper: k.copper,
      parts: k.parts,
      nets: k.nets,
    },
    stub,
  );
  const st = json.filter((e) => e.type === 'source_trace');
  assert.ok(
    st.some((t) => /source's own copper/.test(t.display_name) && t.connected_source_port_ids.length === 2),
    'A: joined by its kept track',
  );
  assert.equal(
    st.filter((t) => !t.connected_source_net_ids?.length && !/own copper/.test(t.display_name)).length,
    1,
    'only B is left to route',
  );
  const viasBy = () => json.filter((e) => e.type === 'pcb_via').length;
  assert.equal(viasBy(), 2, 'R1.2 reaches GND by its kept via; R3.2 gets one');
  assert.deepEqual(
    sameCircuit(json, src).map((f) => f.level),
    ['pass'],
  );
  assert.match(
    k.notes.join(' | '),
    /the source's own routing kept: 3 tracks and 1 vias in 2 pieces, and 1 escapes routed on from where they leave/,
    "B kept from R2 to the block's edge",
  );
  assert.deepEqual(
    k.copper.stubs.map((b) => b.pin),
    ['R2.pin2'],
  );
  assert.equal(
    arrange(moved, { R2: { x: 0, y: 0 } }).kept.islands.length,
    1,
    'R2 moved apart: the A track is left to routing',
  );
});

test("smoothing: the router's tracks pulled tight; the source's kept routing stays exactly where it was, and the checks say so", async () => {
  const src =
    fromKicadPcb(`(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (1 "In1.Cu" signal) (2 "In2.Cu" signal) (31 "B.Cu" signal))
    (net 0 "") (net 1 "A") (net 2 "GND") (net 3 "B")
    (footprint "R:R" (layer "F.Cu") (at 3 5) (property "Reference" "R1")
      (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "GND")))
    (footprint "R:R" (layer "F.Cu") (at 3 8) (property "Reference" "R2")
      (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 3 "B")))
    (footprint "R:R" (layer "F.Cu") (at 15 8) (property "Reference" "R3")
      (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 3 "B")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "GND")))
    (segment (start 2.5 5) (end 2.5 8) (width 0.2) (layer "F.Cu") (net 1))
    (segment (start 3.5 5) (end 4.5 5) (width 0.2) (layer "F.Cu") (net 2)) (via (at 4.5 5) (size 0.5) (drill 0.25) (layers "F.Cu" "B.Cu") (net 2))
    (segment (start 3.5 8) (end 14.5 8) (width 0.2) (layer "F.Cu") (net 3))
    (zone (net 2) (net_name "GND") (layer "In1.Cu"))
    (gr_rect (start 0 0) (end 20 12) (layer "Edge.Cuts")))`);
  const moved = moveGroup(src, ['R1', 'R2'], { turn: 90, dx: 1 }, { keep: true }),
    k = clone(moved, { layers: 4 });
  // A router that wiggles: each connection zigzags between its ends
  const wiggly = {
    route: async (json, toRoute) => ({
      traces: toRoute.map((c) => {
        const p = (t, dy, layer = 'top') => ({
          route_type: 'wire',
          x: c.a.x + (c.b.x - c.a.x) * t,
          y: c.a.y + (c.b.y - c.a.y) * t + dy,
          width: 0.2,
          layer,
        });
        const via = (t, from, to) => ({
          route_type: 'via',
          x: p(t, 0).x,
          y: p(t, 0).y,
          from_layer: from,
          to_layer: to,
        }); // over to the back and back again
        const route = [
          { ...p(0, 0), start_pcb_port_id: c.a.pcb.pcb_port_id },
          p(0.15, 0.4),
          p(0.3, 0),
          via(0.3, 'top', 'bottom'),
          p(0.3, 0, 'bottom'),
          p(0.45, -0.4, 'bottom'),
          p(0.6, 0, 'bottom'),
          via(0.6, 'bottom', 'top'),
          p(0.6, 0),
          p(0.8, 0.4),
          { ...p(1, 0), end_pcb_port_id: c.b.pcb.pcb_port_id },
        ];
        return {
          source_trace_id: c.id,
          route,
          vias: route
            .filter((q) => q.route_type === 'via')
            .map((q) => ({
              x: q.x,
              y: q.y,
              hole_diameter: 0.3,
              outer_diameter: 0.6,
              from_layer: q.from_layer,
              to_layer: q.to_layer,
            })),
        };
      }),
    }),
  };
  const board = {
    outline: k.outline,
    thickness: 1.6,
    track: 0.2,
    autoroute: true,
    layers: 4,
    planes: k.planes,
    copper: k.copper,
    parts: k.parts,
    nets: k.nets,
  };
  const plain = await render(board, wiggly),
    smoothed = await render({ ...board, smooth: true }, wiggly);
  const routed = (j) => j.filter((e) => e.type === 'pcb_trace' && e.rulecad_routed);
  const kept = (j) => JSON.stringify(j.filter((e) => e.type === 'pcb_trace' && e.rulecad_kept).map((e) => e.route));
  assert.ok(routed(plain).length >= 1);
  assert.ok(
    routed(smoothed).every((t, i) => t.route.length < routed(plain)[i].route.length),
    JSON.stringify(routed(smoothed).map((t, i) => [t.route.length, routed(plain)[i].route.length])),
  );
  assert.ok(
    routed(smoothed).every((t, i) =>
      ['x', 'y'].every(
        (c) => t.route[0][c] === routed(plain)[i].route[0][c] && t.route.at(-1)[c] === routed(plain)[i].route.at(-1)[c],
      ),
    ),
    'ends where they were',
  );
  assert.equal(kept(smoothed), kept(plain), 'the kept routing untouched');
  assert.deepEqual(
    smoothed.filter((e) => e.type === 'pcb_via').map((e) => [e.x, e.y, e.route]),
    plain.filter((e) => e.type === 'pcb_via').map((e) => [e.x, e.y, undefined]),
    'vias where they were, and still vias',
  );
  assert.ok(kept(plain).length > 2);
  const found = await checks(smoothed, values({}), null, { circuit: src, arranged: moved });
  assert.ok(finds(found, 'pass', 'pcb.kept', { moved: 0, vias: 1 }), listed(found));
});

test("a routed track's kept escape: followed back from the joint along its own net, to a via or a branch", () => {
  const w = (x, y) => ({ route_type: 'wire', x, y, width: 0.15, layer: 'top' });
  const kept = (a, b, id = 's1') => ({
    type: 'pcb_trace',
    pcb_trace_id: `k${a.join()}${b.join()}`,
    source_trace_id: id,
    rulecad_kept: true,
    route: [w(...a), w(...b)],
  });
  const out = [
    kept([0, 0], [0, -2]),
    kept([0, -2], [-3, -2]),
    kept([0, -2], [5, 5], 's2'), // another net's track meets it: not followed
    {
      type: 'pcb_trace',
      pcb_trace_id: 'r',
      source_trace_id: 's1',
      rulecad_routed: true,
      route: [w(-3, -2), w(2, -3), { ...w(4, -3), end_pcb_port_id: 'p' }],
    },
  ];
  const c = stubChains(out).get('r');
  assert.deepEqual(
    c.start.lead.map((p) => [p.x, p.y]),
    [
      [0, 0],
      [0, -2],
      [-3, -2],
    ],
  );
  assert.equal(c.end, undefined, 'its other end is on a pad');
  out.push(kept([0, -2], [1, -1])); // a branch at the corner: followed only to there
  assert.equal(stubChains(out).get('r'), undefined, 'one segment: nothing to cut back');
});

test('round and rounded pads keep their shape: a test point is a circle, a rounded pad has its corners', async () => {
  const c = fromKicadPcb(`(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
    (footprint "T:TP" (layer "F.Cu") (at 3 5) (property "Reference" "TP1") (pad "1" smd circle (at 0 0) (size 1 1) (layers "F.Cu") (net 1 "A")))
    (footprint "R:R" (layer "F.Cu") (at 6 5) (property "Reference" "R1")
      (pad "1" smd roundrect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (roundrect_rratio 0.25) (net 1 "A")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "B")))
    (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))`);
  assert.equal(c.parts[1].pads[0].corner, 0.125, 'a quarter of the shorter side');
  const k = clone(c),
    json = await render(
      { outline: k.outline, thickness: 1.6, track: 0.2, autoroute: true, parts: k.parts, nets: k.nets },
      stub,
    );
  const pads = json.filter((e) => e.type === 'pcb_smtpad');
  assert.deepEqual([pads[0].shape, pads[0].radius], ['circle', 0.5]);
  assert.deepEqual([pads[1].shape, pads[1].corner_radius, pads[2].corner_radius], ['rect', 0.125, undefined]);
});

test('kept copper joins as KiCad joins it: a track ending short of a pad by less than its half-width, two pieces meeting at a pad', async () => {
  // A: R1.1 to R2.1 by a track stopping 0.05 mm short of R2's pad; R2.1 on to R3.1 by a second piece from the pad's far side
  const src =
    fromKicadPcb(`(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal)) (net 0 "") (net 1 "A") (net 2 "B")
    (footprint "R:R" (layer "F.Cu") (at 3 5) (property "Reference" "R1")
      (pad "1" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "B")))
    (footprint "R:R" (layer "F.Cu") (at 7 5) (property "Reference" "R2")
      (pad "1" smd rect (at 0 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0 2) (size 0.6 0.5) (layers "F.Cu") (net 2 "B")))
    (footprint "R:R" (layer "F.Cu") (at 11 5) (property "Reference" "R3")
      (pad "1" smd rect (at 0 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0 2) (size 0.6 0.5) (layers "F.Cu") (net 2 "B")))
    (segment (start 3.5 5) (end 6.65 5) (width 0.2) (layer "F.Cu") (net 1))
    (segment (start 7.2 5) (end 11 5) (width 0.2) (layer "F.Cu") (net 1))
    (gr_rect (start 0 0) (end 14 10) (layer "Edge.Cuts")))`);
  const moved = moveGroup(src, ['R1', 'R2', 'R3'], {}, { keep: true });
  assert.deepEqual(
    moved.kept.islands.map((k) => k.pins),
    [
      ['R1.1', 'R2.1'],
      ['R2.1', 'R3.1'],
    ],
    'the short track still reaches R2.1',
  );
  const k = clone(moved);
  let asked;
  await render(
    { outline: k.outline, thickness: 1.6, track: 0.2, autoroute: true, copper: k.copper, parts: k.parts, nets: k.nets },
    {
      route: async (json, toRoute) => {
        asked = toRoute.map(({ a, b }) => [a.source.name, b.source.name]);
        return { traces: [] };
      },
    },
  );
  assert.deepEqual(
    asked,
    [
      ['pin2', 'pin2'],
      ['pin2', 'pin2'],
    ],
    'only B (three pins, two joins) is routed: A is joined by its kept pieces',
  );
});

test("the router sees existing vias at their real size, and keeps a board's own clearance", async () => {
  const c = fromKicadPcb(KICAD),
    k = clone(moveGroup(c, ['R1', 'R2', 'R3', 'R4', 'J1'], {}, { keep: true }), { layers: 4, planes: ['B'] });
  let srj;
  await render(
    {
      outline: k.outline,
      thickness: 1.2,
      track: 0.2,
      autoroute: true,
      layers: 4,
      planes: k.planes,
      parts: k.parts,
      nets: k.nets,
      via_pad: 0.5,
      via_hole: 0.25,
      clearance: 0.15,
    },
    {
      route: async (json, toRoute, board) => {
        srj = await routeInput(json, toRoute, board);
        return { traces: [] };
      },
    },
  );
  assert.equal(srj.defaultObstacleMargin, 0.15);
  assert.ok(
    srj.obstacles.some((o) => o.width === 0.5 && o.height === 0.5),
    "a plane via, 0.5 mm, not the board's smallest",
  );
  // A plane net's pads are joined by the plane: each is tied only to itself and its own links, not to the whole net
  const pin = (o) => `${o.circuitJsonMetadata?.source_component_name}.${o.circuitJsonMetadata?.source_port_name}`;
  const planePads = srj.obstacles.filter((o) =>
    k.planes.B.pins.some((q) => pin(o) === q || pin(o) === q.replace('.', '.pin')),
  );
  assert.ok(planePads.length > 0);
  assert.ok(
    planePads.every((o) => !o.connectedTo.some((x) => x.startsWith('connectivity_net'))),
    'no plane pad is tied to the net as a whole',
  );
  assert.ok(
    srj.obstacles
      .filter((o) => !planePads.includes(o) && o.circuitJsonMetadata)
      .some((o) => o.connectedTo.some((x) => x.startsWith('connectivity_net'))),
    "other nets' pads still are",
  );
});

test("necking: two routed tracks a little too close are narrowed where they pass, to the fab's smallest track", async () => {
  // Two straight connections 0.214 mm apart, centre to centre, at 0.15 mm wide: a 0.064 mm gap
  const pad = (pin) => ({ pin, smd: true, hint: pin, x: 0, y: 0, w: 0.4, h: 0.4 });
  const part = (name, x, y) => ({ name, ftype: 'simple_chip', x, y, layer: 'top', rotation: 0, pads: [pad('pin1')] });
  let json;
  await render(
    {
      center: { x: 0, y: 0 },
      width: 20,
      height: 10,
      thickness: 1.6,
      track: 0.15,
      autoroute: true,
      parts: [part('A1', -4, 0), part('A2', 4, 0), part('B1', -4, 0.214), part('B2', 4, 0.214)],
      nets: { A: ['A1.pin1', 'A2.pin1'], B: ['B1.pin1', 'B2.pin1'] },
    },
    {
      route: async (j) => {
        json = j;
        return { traces: [] };
      },
    },
  );
  const line = (id, y) => ({
    source_trace_id: id,
    route: [
      { route_type: 'wire', x: -4, y, width: 0.15, layer: 'top' },
      { route_type: 'wire', x: 4, y, width: 0.15, layer: 'top' },
    ],
    vias: [],
  });
  const necked = await neckDown(json, [line('source_trace_0', 0), line('source_trace_1', 0.214)], 0.1);
  assert.deepEqual(
    necked.map((t) => t.route.map((p) => p.width)),
    [
      [0.1, 0.1],
      [0.1, 0.1],
    ],
    'both narrowed: a 0.114 mm gap',
  );
});

test('parts the source keeps off its BOM and placement files (edge pads, test points) stay off them', async () => {
  const c = fromKicadPcb(`(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
    (footprint "R:R" (layer "F.Cu") (at 3 5) (property "Reference" "R1") (property "LCSC" "C25744") (attr smd)
      (pad "1" smd rect (at -0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 1 "A")) (pad "2" smd rect (at 0.5 0) (size 0.6 0.5) (layers "F.Cu") (net 2 "B")))
    (footprint "T:TP" (layer "F.Cu") (at 7 5) (property "Reference" "TP1") (attr exclude_from_pos_files exclude_from_bom)
      (pad "1" smd circle (at 0 0) (size 1 1) (layers "F.Cu") (net 1 "A")))
    (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))`);
  assert.deepEqual(
    c.parts.map((p) => [p.ref, p.bom, p.place]),
    [
      ['R1', undefined, undefined],
      ['TP1', false, false],
    ],
  );
  const k = clone(c),
    json = await render(
      { outline: k.outline, thickness: 1.6, track: 0.2, autoroute: true, parts: k.parts, nets: k.nets },
      stub,
    );
  const fab = await fabFiles(json, 'x');
  assert.match(fab['x-bom.csv'], /R1/);
  assert.doesNotMatch(fab['x-bom.csv'], /TP1/);
  assert.doesNotMatch(fab['x-cpl.csv'], /TP1/);
});

test("3D models: KiCad's VRML read in mm, a STEP file measured, each model placed on its part (turned, or under the board on the back)", async () => {
  // A square face 0.2 x 0.2 tenths of an inch (0.508 mm), 0.1 up: two triangles
  const tris = wrlMesh(
    'Shape { geometry IndexedFaceSet { coordIndex [0,1,2,3,-1] coord Coordinate { point [0 0 0.1,0.2 0 0.1,0.2 0.2 0.1,0 0.2 0.1] } } }',
  );
  assert.equal(tris.length, 2);
  assert.deepEqual(
    tris[0][1].map((n) => Math.round(n * 1000) / 1000),
    [0.508, 0, 0.254],
  );
  const step =
    "ISO-10303-21; DATA; #1=SI_UNIT(.MILLI.,.METRE.); #2=CARTESIAN_POINT('',(-1.,0.,0.)); #3=CARTESIAN_POINT('',(2.,3.,1.5)); ENDSEC;";
  assert.deepEqual(stepBounds(step), { min: [-1, 0, 0], max: [2, 3, 1.5] });
  assert.deepEqual(
    stepBounds(step.replace('SI_UNIT(.MILLI.,.METRE.)', "CONVERSION_BASED_UNIT('INCH')")).max,
    [50.8, 76.2, 38.1],
    'inches',
  );
  // A 1 x 2 x 1 box model on a part turned 90 at (10, 0) on top, and the same on the back at (-10, 0)
  const model = (x, layer, rotation, turn = 0) => ({
    type: 'cad_component',
    rulecad_model: {
      box: { min: [0, 0, 0], max: [1, 2, 1] },
      scale: [1, 1, 1],
      rotate: [0, 0, 0],
      offset: [0, 0, 0],
      turn,
      x,
      y: 0,
      rotation,
      layer,
    },
  });
  const bounds = (t) => {
    const p = t.flat();
    return [0, 1, 2].map((i) => [Math.min(...p.map((v) => v[i])), Math.max(...p.map((v) => v[i]))]);
  };
  assert.deepEqual(
    bounds(partModels([model(10, 'top', 90)], { thickness: 1.6 })),
    [
      [8, 10],
      [0, 1],
      [1.6, 2.6],
    ],
    "turned a quarter, on the board's top",
  );
  assert.deepEqual(
    bounds(partModels([model(-10, 'bottom', 0)], { thickness: 1.6 })),
    [
      [-11, -10],
      [0, 2],
      [-1, 0],
    ],
    'on the back: mirrored as its pads are, hanging below',
  );
  assert.deepEqual(
    bounds(partModels([model(-10, 'bottom', 0, 180)], { thickness: 1.6 })),
    [
      [-10, -9],
      [-2, 0],
      [-1, 0],
    ],
    'on the back, with the half turn clone gives its model: turned over top to bottom (as KiCad flips a footprint)',
  );
});

test('labels: one hemmed in by pads goes to the nearest clear place, with a small triangle pointing at its pin', () => {
  // A pin at (0, 0) with pads all round its label's place; open board above
  const pads = [
    [-1.1, 0],
    [1.1, 0],
    [0, -1.1],
    [0, 1.1],
    [0, 2.2],
    [0, -2.2],
  ].map(([x, y]) => ({ x, y, w: 1.2, h: 1 }));
  const [slid, pointed] = slideClear(
    [
      { text: 'A', x: 0, y: 0, size: 1 },
      { text: 'B', x: 0, y: 0, size: 1, to: { x: 0, y: 0.6 } },
    ],
    pads,
  );
  assert.equal(slid.clash, true, 'a label with nowhere to slide stays put, marked');
  assert.ok(!pointed.clash && pointed.to, 'a pointing label finds a place');
  const b = { x: pointed.x, y: pointed.y, w: 0.75, h: 1 };
  assert.ok(
    pads.every((q) => Math.abs(q.x - b.x) >= (q.w + b.w) / 2 || Math.abs(q.y - b.y) >= (q.h + b.h) / 2),
    'clear of every pad',
  );
  const a = arrowPath(b, pointed.to);
  assert.equal(a.head.length, 4, 'a closed triangle');
  const tip = a.head[1],
    base = { x: (a.head[0].x + a.head[2].x) / 2, y: (a.head[0].y + a.head[2].y) / 2 };
  assert.ok(
    Math.hypot(tip.x - pointed.to.x, tip.y - pointed.to.y) < Math.hypot(base.x - pointed.to.x, base.y - pointed.to.y),
    'its tip points at the pin',
  );
  const lone = slideClear([{ text: 'C', x: 0, y: 0, size: 1, to: { x: 0, y: 0 } }], [{ x: 0, y: 0, w: 30, h: 30 }]);
  assert.ok(lone[0].clash && !lone[0].to, 'nowhere clear: it stays put, without its pointer');
});

test("pin headers in a 3D model: a pin and spacer at each hole, under the board; a hole keeps tracks out of a screw head's room", async () => {
  const m = pinHeaders(
    [
      { x: 0, y: 0 },
      { x: 2.54, y: 0 },
    ],
    { thickness: 1.6 },
  );
  assert.equal(m.boxes.length, 4, 'a spacer and a pin for each hole');
  const tris = partModels(
    [{ type: 'cad_component', rulecad_model: { ...m, x: 10, y: 5, rotation: 0, layer: 'top' } }],
    { thickness: 1.6 },
  );
  const zs = tris.flat().map((v) => v[2]),
    xs = tris.flat().map((v) => v[0]);
  assert.deepEqual(
    [Math.min(...zs), Math.max(...zs)],
    [-8.5, 3],
    'pins from 6 mm below the spacer to 3 mm above it; the spacer under the board',
  );
  assert.deepEqual([Math.min(...xs), Math.max(...xs)], [8.73, 13.81], 'where the part is');
  let srj;
  await render(
    {
      center: { x: 0, y: 0 },
      width: 20,
      height: 10,
      thickness: 1.6,
      track: 0.2,
      autoroute: true,
      holes: [{ x: 5, y: 0, d: 2.1, keepout: 1.9 }],
      parts: [part('R1', '0603', -5, 0), part('R2', '0603', 0, 3)],
      nets: { A: ['R1.pin1', 'R2.pin1'] },
    },
    {
      route: async (json, toRoute, board) => {
        srj = await routeInput(json, toRoute, board);
        return { traces: [] };
      },
    },
  );
  const hole = srj.obstacles.find((o) => o.isNonPlatedHole);
  assert.equal(hole.width, 3.8, "the router keeps out of the screw head's room, not just the hole");
});

test('the board in 3D: a hole set off-centre in its pad is drilled where the fab drills it', () => {
  const json = [
    { type: 'pcb_board', center: { x: 0, y: 0 }, width: 10, height: 10, thickness: 1.6 },
    {
      type: 'pcb_plated_hole',
      x: 0,
      y: 0,
      hole_diameter: 1,
      hole_offset_x: -2,
      hole_offset_y: 0,
      outer_width: 3,
      outer_height: 1.7,
      shape: 'circular_hole_with_rect_pad',
    },
  ];
  const { board } = solids(json, { thickness: 1.6 });
  const near = (x) =>
    board.polygons.some((p) => p.vertices.some((v) => Math.abs(v[0] - x) < 0.01 && Math.abs(v[1]) < 0.01));
  assert.ok(near(-2.5) && near(-1.5), 'the hole is at the offset');
  assert.ok(!near(0.5), "not at the pad's centre");
});

test('pins added to a clone: on a source net, or a new net to a pin the source leaves free; the circuit check names them', async () => {
  const c = fromKicadPcb(KICAD),
    k0 = clone(c, { layers: 4, planes: ['B'] });
  const free = c.parts.find((p) => p.ref === 'R4'),
    freePin = free.pads.find((q) => !q.net)?.pin;
  assert.throws(() => addPins(c, 'J1', [{ pin: '9', net: 'NOPE' }]), /no net NOPE/);
  const anyNet = Object.keys(c.nets).find((n) => !k0.planes[n]);
  const a = addPins(c, 'J1', [{ pin: '9', net: anyNet, x: 3, y: 3, w: 1, h: 1, hole: 0.5 }]);
  assert.ok(a.nets[anyNet].includes('J1.9'));
  assert.deepEqual(a.added, [{ pin: 'J1.9', net: anyNet }]);
  if (freePin)
    assert.ok(
      addPins(c, 'J1', [{ pin: '9', net: 'NEW', joins: [`R4.${freePin}`] }]).nets.NEW.includes(`R4.${freePin}`),
    );
  const k = clone(a, { layers: 4, planes: ['B'] });
  const json = await render(
    {
      outline: k.outline,
      thickness: 1.2,
      track: 0.2,
      autoroute: true,
      layers: 4,
      planes: k.planes,
      parts: k.parts,
      nets: k.nets,
      holes: k.holes,
    },
    { route: async () => ({ traces: [] }) },
  );
  {
    // (the pin, named in the words of pcb.circuit.extra)
    const extra = (list) => list.find((f) => f.code === 'pcb.circuit.extra')?.text ?? '';
    assert.match(
      extra(sameCircuit(json, c, { layers: 4, planes: ['B'] })),
      /: J1\.pin9/,
      'undeclared, the new pin fails',
    );
    const told = sameCircuit(json, c, { layers: 4, planes: ['B'] }, a.added);
    assert.doesNotMatch(extra(told), /J1\.pin9 in/, 'declared, it is expected');
  }
});

test('a routed track hugging the board edge is moved in by what it lacks', async () => {
  const pad = (pin) => ({ pin, smd: true, hint: pin, x: 0, y: 0, w: 0.4, h: 0.4 });
  const part = (name, x, y) => ({ name, ftype: 'simple_chip', x, y, layer: 'top', rotation: 0, pads: [pad('pin1')] });
  let json;
  await render(
    {
      center: { x: 0, y: 0 },
      width: 20,
      height: 10,
      thickness: 1.6,
      track: 0.15,
      autoroute: true,
      parts: [part('A1', -6, 0), part('A2', 6, 0)],
      nets: { A: ['A1.pin1', 'A2.pin1'] },
    },
    {
      route: async (j) => {
        json = j;
        return { traces: [] };
      },
    },
  );
  const w = (x, y) => ({ route_type: 'wire', x, y, width: 0.15, layer: 'top' });
  const hug = { source_trace_id: 'source_trace_0', route: [w(-6, 0), w(-4, 4.8), w(4, 4.8), w(6, 0)], vias: [] }; // 0.2 mm from the top edge
  const [t] = await neckDown(json, [hug], 0.1);
  assert.ok(t.route[1].y < 4.75 && t.route[2].y < 4.75, `moved in: ${t.route[1].y}`);
  assert.deepEqual([t.route[0].y, t.route[3].y], [0, 0], 'its ends stay on their pads');
});

test("KiCad's files: every pad, track and via on its named net; an off-centre hole where KiCad drills it; the board's rules", () => {
  const json = [
    { type: 'pcb_board', min_trace_width: 0.1, min_board_edge_clearance: 0.2 },
    { type: 'source_component', source_component_id: 'c1', name: 'J2' },
    { type: 'source_port', source_port_id: 'a', source_component_id: 'c1', name: 'pin1', pin_number: 1 },
    { type: 'source_port', source_port_id: 'b', source_component_id: 'c1', name: 'pin1', pin_number: 1 }, // the same pin's second pad
    { type: 'source_port', source_port_id: 'c', source_component_id: 'c1', name: 'pin2', pin_number: 2 },
    { type: 'source_port', source_port_id: 'd', source_component_id: 'c1', name: 'pin3', pin_number: 3 }, // joined to nothing
    {
      type: 'source_trace',
      source_trace_id: 't',
      connected_source_port_ids: ['a', 'c'],
      connected_source_net_ids: [],
      rulecad_net: '/USB+',
    },
    { type: 'pcb_trace', pcb_trace_id: 'p', source_trace_id: 't', route: [] },
    { type: 'pcb_via', pcb_via_id: 'v', pcb_trace_id: 'p', outer_diameter: 0.3, hole_diameter: 0.2 },
  ];
  const n = kicadNets(json),
    key = (id) =>
      n.find((e) => e.source_port_id === id || e.pcb_trace_id === id || e.pcb_via_id === id)
        ?.subcircuit_connectivity_map_key;
  assert.ok(
    key('a') && ['b', 'c', 'p', 'v'].every((id) => key(id) === key('a')),
    'one net: both pads of pin 1, pin 2, the track and its via',
  );
  assert.equal(key('d'), undefined, 'a pin on its own: no net');
  assert.equal(n.find((e) => e.type === 'source_net' && e.subcircuit_connectivity_map_key === key('a')).name, '/USB+');
  assert.equal(json.length, 9, 'the input unchanged');
  // the converter writes a pad at its copper; KiCad drills at the pad's place and moves the copper by the offset
  const pad =
    '(pad "1" thru_hole rect\n      (at -29.275 -4.485 0)\n      (size 3 1.7)\n      (drill 1\n        (offset -0.7 0)\n      )\n    )\n    (pad "31" thru_hole circle\n      (at -29.975 -1.945 0)\n      (drill 1.3)\n    )';
  const fixed = patchKicadPcb(pad, []);
  assert.match(fixed, /\(at -28\.575 -4\.485 0\)/);
  assert.match(fixed, /\(at -29\.975 -1\.945 0\)/, 'a pad with no offset stays');
  const { pro, dru } = kicadProject(n, { clearance: 0.1 });
  assert.deepEqual(
    [
      JSON.parse(pro).board.design_settings.rules.min_via_diameter,
      JSON.parse(pro).board.design_settings.rules.min_copper_edge_clearance,
    ],
    [0.3, 0.2],
  );
  assert.match(dru, /^\(version 1\)/);
});

test("a via's hole against tracks of other nets, edge to edge: a thin ring leaves less room than the copper clearance says", () => {
  const w = (x, y) => ({ route_type: 'wire', x, y, width: 0.2, layer: 'top' });
  const json = [
    { type: 'source_trace', source_trace_id: 'A', connected_source_port_ids: ['a'] },
    { type: 'source_trace', source_trace_id: 'B', connected_source_port_ids: ['b'] },
    { type: 'pcb_trace', pcb_trace_id: 'ta', source_trace_id: 'A', route: [w(-1, 0), w(0, 0)] },
    { type: 'pcb_via', pcb_via_id: 'v', pcb_trace_id: 'ta', x: 0, y: 0, outer_diameter: 0.3, hole_diameter: 0.2 },
    { type: 'pcb_trace', pcb_trace_id: 'tb', source_trace_id: 'B', route: [w(-1, 0.4), w(1, 0.4)] },
  ]; // 0.15 mm from the via's copper
  const [g] = viaHoleGaps(json);
  assert.ok(Math.abs(g.gap - 0.2) < 1e-9, `${g.gap}: 0.4 less the hole's radius and the track's half width`);
  json[4].route = [w(-1, 0.35), w(1, 0.35)];
  assert.ok(viaHoleGaps(json)[0].gap < 0.2);
  json[4].source_trace_id = 'A'; // its own net: not measured
  assert.equal(viaHoleGaps(json).length, 0);
});

test("a pin with two pads apart (a USB-C socket's two VBUS pads) gets a track between them; pads that touch, or a plane net's, don't", async () => {
  const smd = (pin, x) => ({ pin, smd: true, x, y: 0, w: 0.5, h: 0.8 });
  let asked = [];
  const router = {
    route: async (json, toRoute) => {
      asked = toRoute.map((c) => [c.t.from.join('.'), c.t.to.join('.')]);
      return { traces: [] };
    },
  };
  const board = (nets, j1) => ({
    center: { x: 0, y: 0 },
    width: 20,
    height: 10,
    thickness: 1.6,
    track: 0.2,
    autoroute: true,
    nets,
    parts: [
      { name: 'J1', ftype: 'simple_chip', x: 0, y: 0, pads: j1 },
      { name: 'R1', ftype: 'simple_chip', x: 0, y: 3, pads: [smd('1', -1), smd('2', 1)] },
    ],
  });
  await render(board({ VBUS: ['J1.4', 'R1.1'] }, [smd('4', -3), smd('4', 3), smd('5', 0)]), router);
  assert.equal(asked.length, 2, JSON.stringify(asked));
  assert.ok(
    asked.some(([a, b]) => /^J1\.(pin)?4#4#0$/.test(a) && /^J1\.(pin)?4#4#1$/.test(b)),
    JSON.stringify(asked),
  );
  await render(board({ VBUS: ['J1.4', 'R1.1'] }, [smd('4', -0.2), smd('4', 0.2), smd('5', 3)]), router);
  assert.equal(asked.length, 1, 'pads that touch are one copper');
});

test('an oval surface pad is read with its round ends, as a rectangle with its corners rounded all the way', () => {
  const c = fromKicadPcb(`(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal)) (net 0 "")
    (footprint "Q:SOT-563" (layer "F.Cu") (at 5 5) (property "Reference" "Q2") (pad "5" smd oval (at 0.75 0) (size 0.7 0.34) (layers "F.Cu")))
    (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))`);
  assert.equal(c.parts[0].pads[0].corner, 0.17);
});

const SLOTTED = `(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal)) (net 0 "")
  (footprint "J:USB" (layer "F.Cu") (at 10 10) (property "Reference" "J1")
    (pad "S1" thru_hole oval (at -2 0) (size 1 2.2) (drill oval 0.6 1.8) (layers *.Cu *.Mask)))
  (gr_rect (start 0 0) (end 20 20) (layer "Edge.Cuts")))`;
const slottedBoard = () => {
  const k = clone(fromKicadPcb(SLOTTED));
  return render({ outline: k.outline, thickness: 1.6, track: 0.2, parts: k.parts, nets: k.nets });
};

test('a slotted hole stays a slot, from the source board to the board', async () => {
  const hole = (await slottedBoard()).find((e) => e.type === 'pcb_plated_hole');
  assert.deepEqual(
    [hole.shape, hole.hole_width, hole.hole_height, hole.rect_pad_width, hole.rect_pad_height],
    ['pill_hole_with_rect_pad', 0.6, 1.8, 1, 2.2],
  );
  assert.equal(needsKicadFab([hole]), true, 'a slot needs KiCad');
  assert.equal(
    needsKicadFab([{ type: 'pcb_plated_hole', rect_border_radius: 0.5 }]),
    false,
    'a rounded pad with no plane to touch',
  );
  assert.equal(
    needsKicadFab([{ type: 'pcb_plated_hole', rect_border_radius: 0.5 }, { type: 'pcb_copper_pour' }]),
    true,
    'a rounded pad beside a plane',
  );
});

test('drill files against the design: a hole missing, moved or the wrong size, a slot drilled round, a hole too many', () => {
  const design = [
    { type: 'pcb_via', x: 1, y: 2, hole_diameter: 0.2 },
    { type: 'pcb_via', x: 1, y: 2, hole_diameter: 0.2 },
    { type: 'pcb_plated_hole', x: 5, y: 5, hole_width: 0.6, hole_height: 1.8 },
    { type: 'pcb_hole', x: 9, y: 9, hole_diameter: 2 },
  ];
  const pth = (t) => `T1C0.200\nT2C0.600\n%\nT1\nX1.0Y2.0\nT2\n${t}\nM30`,
    npth = 'T1C2.000\n%\nT1\nX9.0Y9.0\nM30',
    slot = 'X5.0Y5.6G85X5.0Y4.4';
  assert.deepEqual(drillMismatches(design, pth(slot), npth), [], 'a via laid twice is drilled once');
  assert.match(
    drillMismatches(design, pth('X5.0Y5.0'), npth)[0],
    /0\.6 mm in the file, 0\.6 mm slot running 1\.200 mm in the design/,
  );
  assert.match(
    drillMismatches(design, pth(`${slot}\nT1\nX7.0Y7.0`), npth)[0],
    /hole at \(7\.000, 7\.000\) the design doesn't have/,
  );
  assert.match(drillMismatches(design, pth(slot), 'T1C2.000\n%\nM30')[0], /no unplated hole at \(9\.000, 9\.000\)/);
});

test(
  "KiCad plots the fab files: every layer named for the fab, a real slot, the design's origin",
  { skip: !kicadCli() && "KiCad isn't installed" },
  async () => {
    const files = await kicadFab(await slottedBoard(), 'b', { allow: () => true });
    assert.deepEqual(Object.keys(files).sort(), [
      'b-NPTH.DRL',
      'b-PTH.DRL',
      'b.GBL',
      'b.GBO',
      'b.GBP',
      'b.GBS',
      'b.GKO',
      'b.GTL',
      'b.GTO',
      'b.GTP',
      'b.GTS',
    ]);
    assert.match(files['b-PTH.DRL'], /G85/);
    const nums = [...files['b.GKO'].matchAll(/X(-?\d+)Y(-?\d+)/g)].map((m) => Math.abs(Number(m[1])) / 1e6);
    assert.ok(
      Math.max(...nums) === 10,
      `the outline runs to 10 mm from the design's origin, not KiCad's page (${Math.max(...nums)})`,
    );
  },
);

test('smoothing keeps clear of a slot along its whole length', () => {
  const w = (x, y) => ({ route_type: 'wire', x, y, width: 0.15, layer: 'top' });
  const json = [
    { type: 'pcb_board', center: { x: 0, y: 0 }, width: 20, height: 20 },
    { type: 'pcb_trace', pcb_trace_id: 't', route: [w(-3, 0.7), w(0, 2), w(3, 0.7)] },
    {
      type: 'pcb_plated_hole',
      pcb_plated_hole_id: 'h',
      shape: 'pill_hole_with_rect_pad',
      x: 0,
      y: 0,
      hole_width: 0.6,
      hole_height: 1.8,
      rect_pad_width: 0.6,
      rect_pad_height: 1.8,
    },
  ];
  // straight along y = 0.7 it would cross the slot's top end, which a circle at the narrow width wouldn't reach
  assert.equal(smoothCircuit(json, { clearance: 0.1 }).changed, 0);
});

test('smoothing keeps clear of an unplated slot, turned as it is, and passes close by its side (#1138)', () => {
  const w = (x, y) => ({ route_type: 'wire', x, y, width: 0.15, layer: 'top' });
  const past = (y, turn) => {
    const json = [
      { type: 'pcb_board', center: { x: 0, y: 0 }, width: 20, height: 20 },
      { type: 'pcb_trace', pcb_trace_id: 't', route: [w(-3, y), w(0, y + 1.3), w(3, y)] },
      {
        type: 'pcb_hole',
        pcb_hole_id: 'h',
        hole_shape: 'rotated_pill',
        x: 0,
        y: 0,
        hole_diameter: 0.6,
        hole_width: 0.6,
        hole_height: 1.8,
        ccw_rotation: turn,
      },
    ];
    return smoothCircuit(json, { clearance: 0.1 }).changed;
  };
  assert.equal(past(0.8, 0), 0, 'straight along y = 0.8 it would cross the end of the slot, standing');
  assert.equal(past(0.8, 90), 1, 'and with the slot laid flat it runs by its side');
});

test("a hybrid footprint takes an MX or a Choc v1 switch: both switches' pins, a pair per pin, and holes that fit both", async () => {
  const set = (n) => Object.fromEntries(Object.entries(loadRuleSet(n).rules).map(([k, r]) => [k, r.value])),
    m = set('mx'),
    c = set('choc');
  const k = hybridSwitch('K1', 0, 0, m, c);
  assert.equal(k.pads.length, 4);
  assert.deepEqual(
    k.pads.map((q) => q.pin),
    ['pin1', 'pin1', 'pin2', 'pin2'],
  );
  // every pin of either switch has a hole of its own size at its own place
  for (const [x, y, d] of [
    [m.pcb_pin1_x, m.pcb_pin1_y, m.pcb_pin_drill],
    [m.pcb_pin2_x, m.pcb_pin2_y, m.pcb_pin_drill],
    [c.pcb_pin1_x, c.pcb_pin1_y, c.pcb_pin_drill],
    [c.pcb_pin2_x, c.pcb_pin2_y, c.pcb_pin_drill],
  ])
    assert.ok(
      k.pads.some((q) => q.x === x && q.y === y && q.hole === d),
      `a pin hole at ${x}, ${y}`,
    );
  // pads of different pins keep apart; the centre hole takes either post; each peg hole takes both switches' pegs
  for (const a of k.pads)
    for (const b of k.pads)
      if (a.pin !== b.pin) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) - (a.outer + b.outer) / 2 > 0.5, 'pins apart');
  assert.equal(k.holes[0].d, Math.max(m.pcb_centre_hole, c.pcb_centre_hole));
  for (const h of k.holes.slice(1))
    for (const [px, d] of [
      [m.pcb_peg_x, m.pcb_peg_hole],
      [c.pcb_peg_x, c.pcb_peg_hole],
    ])
      assert.ok(Math.abs(Math.abs(h.x) - px) + d / 2 <= h.d / 2 + 1e-9, 'a peg hole round both pegs');
  // and it draws as one switch in the schematic: two pins, each pin's second pad drawn as its first
  const json = await render({ center: { x: 0, y: 0 }, width: 22, height: 22, parts: [k], traces: [] });
  const sc = json.find((e) => e.type === 'schematic_component'),
    ports = json.filter((e) => e.type === 'schematic_port' && e.schematic_component_id === sc.schematic_component_id);
  assert.equal(ports.length, 2);
});

test('a DO-35 diode: cathode and anode 0.3 in apart, the cathode square, a body and leads through the board in 3D', () => {
  const d = Object.fromEntries(Object.entries(loadRuleSet('do35').rules).map(([k, r]) => [k, r.value]));
  const D = do35('D1', 10, 5, d, { rotation: 90 });
  assert.deepEqual(
    D.pads.map((q) => q.pin),
    ['cathode', 'anode'],
  );
  assert.equal(D.pads[1].x - D.pads[0].x, d.pitch);
  assert.ok(D.pads[0].rect && !D.pads[1].rect, "the cathode's pad is square");
  const zs = D.model.boxes.flatMap((b) => [b.min[2], b.max[2]]);
  assert.ok(
    Math.min(...zs) < -1.6 && Math.max(...zs) <= d.body_d + 1e-9,
    'leads through the board, the body lying on it',
  );
  assert.equal(D.rotation, 90);
});

test("a strip's 3D model: a socket's body on the board, or a header's spacer with its pins", () => {
  const s = stripModel(8, { height: 8.5 }),
    h = stripModel(4, { kind: 'pins' });
  assert.equal(s.boxes.length, 9);
  assert.equal(s.boxes[0].max[2], 8.5);
  assert.equal(h.boxes.length, 5);
  assert.ok(h.boxes[1].max[2] > h.boxes[0].max[2], 'pins above the spacer');
});
