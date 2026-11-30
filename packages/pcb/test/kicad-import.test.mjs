// Parts from KiCad (the README's "Parts from KiCad": fromKicad, then footprint): through-hole pads that aren't round
// (oval copper, a slotted hole, a hole set off its pad's centre) render as KiCad draws them, and a pad turned by
// anything but a quarter turn keeps its turn, or is refused by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fromKicad, footprint, render } from '@rulecad/pcb';

const mod = (pads) =>
  `(footprint "Test" (layer "F.Cu")\n${pads}\n  (fp_line (start -4 -4) (end 4 4) (layer "F.CrtYd"))\n)`;
const board = (data) => ({
  center: { x: 0, y: 0 },
  width: 30,
  height: 30,
  thickness: 1.6,
  track: 0.25,
  parts: [footprint('U1', data, 0, 0)],
});
const holeOf = (json, pin) =>
  json.find((e) => e.type === 'pcb_plated_hole' && e.port_hints?.[1] === `pin${pin}`) ??
  assert.fail(`no plated hole for pin ${pin}`);
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a}, not ${b}`);

test('an oval 1.2 x 2 mm through-hole pad imports with its oval copper and renders', async () => {
  const data = fromKicad(
    mod('  (pad "1" thru_hole oval (at 2.5 0) (size 1.2 2) (drill 0.8) (layers "*.Cu" "*.Mask"))'),
  );
  assert.deepEqual(data.pads[0].rect, { w: 1.2, h: 2, offset: [0, 0] });
  const h = holeOf(await render(board(data)), 1);
  assert.equal(h.shape, 'circular_hole_with_rect_pad');
  near(h.rect_pad_width, 1.2, 'copper width');
  near(h.rect_pad_height, 2, 'copper height');
  near(h.hole_diameter, 0.8, 'hole');
  near(h.x, 2.5, 'x');
});

test('a slotted pad keeps its slot through footprint() and render, turned with the pad', async () => {
  const data = fromKicad(
    mod(
      [
        '  (pad "1" thru_hole oval (at 2.5 0) (size 1.2 2.4) (drill oval 0.8 1.8) (layers "*.Cu" "*.Mask"))',
        '  (pad "2" thru_hole oval (at -2.5 0 90) (size 1.2 2.4) (drill oval 0.8 1.8) (layers "*.Cu" "*.Mask"))',
      ].join('\n'),
    ),
  );
  assert.deepEqual(data.pads[0].rect.slot, [0.8, 1.8]);
  assert.deepEqual(data.pads[1].rect.slot, [1.8, 0.8], 'a quarter turn swaps the slot');
  const fp = footprint('U1', data, 0, 0);
  assert.deepEqual(fp.pads[0].rect.slot, [0.8, 1.8], 'footprint() keeps the slot');
  const json = await render(board(data));
  for (const [pin, w, h] of [
    [1, 0.8, 1.8],
    [2, 1.8, 0.8],
  ]) {
    const e = holeOf(json, pin);
    assert.equal(e.hole_shape, 'pill', `pin ${pin} is drilled as a slot`);
    near(e.hole_width, w, `pin ${pin} slot width`);
    near(e.hole_height, h, `pin ${pin} slot height`);
  }
});

test("a hole set off its pad's centre: the hole where KiCad drills it, the copper moved by the offset", async () => {
  const data = fromKicad(
    mod('  (pad "1" thru_hole rect (at 1 2) (size 2 1.5) (drill 0.8 (offset 0.5 0)) (layers "*.Cu" "*.Mask"))'),
  );
  const h = holeOf(await render(board(data)), 1);
  near(h.x + h.hole_offset_x, 1, 'hole x');
  near(h.y + h.hole_offset_y, -2, 'hole y (KiCad y down, ours up)');
  near(h.x, 1.5, 'copper x');
  near(h.y, -2, 'copper y');
});

test('older footprint data (a slot beside rect, no offset) still renders, slot kept', async () => {
  const data = {
    pads: [{ pin: '1', x: 0, y: 0, hole: 0.8, outer: 2.4, rect: { w: 1.2, h: 2.4 }, slot: [0.8, 1.8] }],
    courtyard: null,
  };
  const h = holeOf(await render(board(data)), 1);
  assert.equal(h.hole_shape, 'pill');
});

test('an SMD pad turned 45 degrees imports turned, as a polygon', async () => {
  const data = fromKicad(mod('  (pad "1" smd rect (at 1 0 45) (size 2 1) (layers "F.Cu" "F.Paste" "F.Mask"))'));
  const p = data.pads[0];
  assert.ok(p.points, `a turned pad is a polygon, not ${JSON.stringify(p)}`);
  const c = Math.SQRT1_2;
  // its long side (2 mm) runs up and to the right: a corner at (1 + c - 0.5c, c + 0.5c)
  assert.ok(
    p.points.some(([x, y]) => Math.abs(x - (1 + c - 0.5 * c)) < 1e-3 && Math.abs(y - (c + 0.5 * c)) < 1e-3),
    `a corner where the turned pad's is: ${JSON.stringify(p.points)}`,
  );
  const json = await render(board(data));
  const pad = json.find((e) => e.type === 'pcb_smtpad');
  assert.equal(pad.shape, 'polygon');
  const ys = pad.points.map((q) => q.y);
  assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 3 * c) < 1e-3, 'the turned pad spans 3/sqrt(2) mm in y');
  // beside it, a pad turned a quarter, and round ones turned any way, keep their plain form
  const { pads } = fromKicad(
    mod(
      [
        '  (pad "1" smd rect (at 0 0 90) (size 2 1) (layers "F.Cu"))',
        '  (pad "2" smd circle (at 3 0 45) (size 1 1) (layers "F.Cu"))',
        '  (pad "3" thru_hole circle (at -3 0 45) (size 1.6 1.6) (drill 0.9) (layers "*.Cu"))',
      ].join('\n'),
    ),
  );
  assert.deepEqual(pads[0], { pin: '1', smd: true, x: 0, y: 0, w: 1, h: 2 });
  assert.deepEqual(pads[1], { pin: '2', smd: true, x: 3, y: 0, w: 1, h: 1 });
  assert.deepEqual(pads[2], { pin: '3', x: -3, y: 0, hole: 0.9, outer: 1.6 });
});

test('a rounded SMD pad turned 30 degrees keeps its round ends, inside its rectangle', () => {
  const p = fromKicad(mod('  (pad "1" smd oval (at 0 0 30) (size 2 1) (layers "F.Cu"))')).pads[0];
  assert.ok(p.points.length > 4, 'an oval is more than four corners');
  // every point is within the oval: within 0.5 mm of its 1 mm spine, turned 30 degrees
  const a = Math.PI / 6;
  for (const [x, y] of p.points) {
    const u = x * Math.cos(a) + y * Math.sin(a),
      v = -x * Math.sin(a) + y * Math.cos(a),
      d = Math.hypot(Math.max(Math.abs(u) - 0.5, 0), v);
    assert.ok(d < 0.5 + 1e-3, `(${x}, ${y}) is outside the oval`);
  }
});

test('a through-hole pad that is not round, turned 45 degrees, is refused by name', () => {
  assert.throws(
    () => fromKicad(mod('  (pad "7" thru_hole oval (at 0 0 45) (size 1.2 2) (drill 0.8) (layers "*.Cu" "*.Mask"))')),
    /pad "7".*45/,
  );
});

const LIB = '/Applications/KiCad/KiCad.app/Contents/SharedSupport/footprints/';
const usbC = `${LIB}Connector_USB.pretty/USB_C_Receptacle_GCT_USB4085.kicad_mod`;
test(
  "KiCad's own USB-C socket (GCT USB4085) imports, renders and keeps its slots",
  { skip: !fs.existsSync(usbC) && "KiCad's footprint library isn't installed" },
  async () => {
    const text = fs.readFileSync(usbC, 'utf8'),
      slots = (text.match(/\(drill oval/g) || []).length;
    const data = fromKicad(text);
    const json = await render(board(data));
    const pills = json.filter((e) => e.type === 'pcb_plated_hole' && e.hole_shape === 'pill');
    assert.ok(slots > 0, 'the socket has slotted pads');
    assert.equal(pills.length, slots, 'every slotted pad is drilled as a slot');
  },
);
