// A part given no place on the schematic is placed there automatically (issue #590). mx(), pico(), hybridSwitch() and
// do35() hand on an empty sch ({}) when given none; the schematic took any sch as a place, skipped its own placing and
// read an x and y that were not there, so the part's symbol, its pins and its labels had no position at all. Now a sch
// counts as a place only when it gives both x and y as numbers, and a part without one goes in the rows a clone's
// parts go in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { do35, hybridSwitch, mx, pico, render } from '@rulecad/pcb';

const set = (name) =>
  Object.fromEntries(
    Object.entries(createRequire(import.meta.url)(`@rulecad/rules/${name}.json`).rules).map(([k, r]) => [k, r.value]),
  );
// Every position a schematic element gives, with where it was found: any x and y, however deep
const positions = (e, where = e.type) =>
  Object.entries(e).flatMap(([k, v]) => {
    if (!v || typeof v !== 'object') return [];
    const here = 'x' in v || 'y' in v || ['center', 'position', 'anchor_position'].includes(k) ? [[where, k, v]] : [];
    return [...here, ...positions(v, `${where}.${k}`)];
  });
const schematicOf = (json) => json.filter((e) => e.type.startsWith('schematic_'));
const finiteEverywhere = (json) => {
  const found = schematicOf(json).flatMap((e) => positions(e));
  assert.ok(found.length > 4, 'the schematic gives positions to read');
  for (const [where, k, p] of found)
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), `${where}.${k} is a place: ${JSON.stringify(p)}`);
};
const board = (parts, more) => ({
  center: { x: 0, y: 0 },
  width: 80,
  height: 70,
  thickness: 1.6,
  track: 0.3,
  parts,
  traces: [],
  ...more,
});
const symbolOf = (json, name) => {
  const source = json.find((e) => e.type === 'source_component' && e.name === name);
  return json.find((e) => e.type === 'schematic_component' && e.source_component_id === source.source_component_id);
};

test('a board with a do35() and an mx() given no sch builds a schematic whose every position is a finite number', async () => {
  const parts = [do35('D1', -15, 10, set('do35')), mx('S1', 5, 0, set('mx'))];
  const json = await render(board(parts, { autoroute: true, nets: { KEY: ['D1.anode', 'S1.pin1'] } }));
  finiteEverywhere(json);
  const d = symbolOf(json, 'D1').center,
    s = symbolOf(json, 'S1').center;
  assert.ok(d.x !== s.x || d.y !== s.y, 'the two parts are not piled on one place');
  // (the connection between them is still shown: its net's name at each end)
  const labels = json.filter((e) => e.type === 'schematic_net_label' && e.text === 'KEY');
  assert.equal(labels.length, 2, "the net's name is at the diode's anode and at the switch's pin");
});

test('a pico() and a hybridSwitch() given no sch are placed too, the Pico with its net on its pin once', async () => {
  const parts = [pico('U1', 20, 0, set('pico')), hybridSwitch('S1', -20, 0, set('mx'), set('choc'))];
  const json = await render(board(parts, { autoroute: true, nets: { COL0: ['U1.pin1', 'S1.pin1'] } }));
  finiteEverywhere(json);
  const labels = json.filter((e) => e.type === 'schematic_net_label' && e.text === 'COL0');
  const portsOf = (name) => {
    const source = json.find((e) => e.type === 'source_component' && e.name === name);
    const ports = json.filter((e) => e.type === 'source_port' && e.source_component_id === source.source_component_id);
    return new Set(ports.map((e) => e.source_port_id));
  };
  const at = (name) => labels.filter((l) => portsOf(name).has(l.source_port_id));
  assert.equal(at('U1').length, 1, "the net's name is at the Pico's pin once, not once for its box and once more");
  assert.ok(at('S1').length >= 1, "and at the switch's pin");
});

test('a part given a place keeps it, and one whose sch only names pins is placed automatically', async () => {
  const named = { ...pico('U1', 20, 0, set('pico')), sch: { pinLabels: { pin1: 'GP0' } } };
  const json = await render(board([mx('S1', -20, 0, set('mx'), { x: 3, y: -2 }), named]));
  finiteEverywhere(json);
  assert.deepEqual(symbolOf(json, 'S1').center, { x: 3, y: -2 });
});

// A chip with a surface pad for pin 1, and a surface pad and a thermal via for pin 9
const chip = (name, x) => ({
  name,
  ftype: 'simple_chip',
  x,
  y: 0,
  layer: 'top',
  courtyard: null,
  pads: [
    { pin: 'pin1', smd: true, hint: '1', x: -4, y: 0, w: 1, h: 1 },
    { pin: 'pin9', smd: true, hint: '9', x: 0, y: 0, w: 3, h: 3 },
    { pin: 'pin9', x: 0, y: 0, hole: 0.3, outer: 0.6 },
  ],
});
const labelsOf = (json) => json.filter((e) => e.type === 'schematic_net_label').map((e) => e.text);

test("a net's name is on a chip's pin once when the pin has several pads, and reads the same at both ends", async () => {
  // (KiCad names a net on its sheet with a / before it: a chip placed here leaves that off, so the switch does too)
  const parts = [chip('U1', 0), mx('S1', 20, 0, set('mx'))];
  const json = await render(board(parts, { autoroute: true, nets: { '/COL0': ['U1.pin9', 'S1.pin1'] } }));
  assert.deepEqual(labelsOf(json), ['COL0', 'COL0'], 'once at each end');
});

test('two chips placed automatically and joined by a drawn track of no net still show that they are joined', async () => {
  const path = [
    { x: -4, y: 0 },
    { x: 16, y: 0 },
  ];
  const traces = [{ from: ['U1', 'pin1'], to: ['U2', 'pin1'], width: 0.3, path, layer: 'bottom' }];
  const json = await render(board([chip('U1', 0), chip('U2', 20)], { traces }));
  assert.equal(labelsOf(json).length, 2, 'a label at each end, as for chips given a place');
});
