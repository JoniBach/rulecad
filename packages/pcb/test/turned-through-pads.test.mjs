// A cloned board's through-hole pads on a part turned by other than a quarter turn (a connector at 45°) are made as
// the source board has them. They used to be drawn square to the board, as if the part were not turned, and a square
// one as a round ring; a hole set off its pad's centre stayed where the unturned part had it. The fab's copper then
// stood crooked to its slot and to the pads beside it, and could come closer to them than the source allows. A ground
// plane's vias keep clear of a plated pad's own corners too, turned or not (issue #1174).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import jscad from '@jscad/modeling';
import { fromKicadPcb, clone, render, checks, fabFiles, kicadFiles, solids } from '@rulecad/pcb';
import { copperShape, toEdge, within } from '../board-shape.mjs';
import { kicadCli, kicadDrc } from '../kicad.mjs';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
const near = (a, b, what, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${what}: ${a}, not ${b}`);
const c45 = Math.SQRT1_2;

// A 30 mm board (KiCad's frame: y down, 0 to 30) with the footprints given
const kicad = (footprints) => `(kicad_pcb (version 20211014) (generator pcbnew)
  (general (thickness 1.6))
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
  (net 0 "") (net 1 "A") (net 2 "B") (net 3 "C") (net 4 "D") (net 5 "E")
${footprints}
  (gr_line (start 0 0) (end 30 0) (layer "Edge.Cuts") (width 0.1))
  (gr_line (start 30 0) (end 30 30) (layer "Edge.Cuts") (width 0.1))
  (gr_line (start 0 30) (end 30 30) (layer "Edge.Cuts") (width 0.1))
  (gr_line (start 0 30) (end 0 0) (layer "Edge.Cuts") (width 0.1))
)`;
// A connector at 45° in the board's middle: an oval, a rectangular and a square pad, a slot in an oval pad, and a
// rectangular pad with its hole set 0.5 mm off its centre (KiCad turns each pad with its part: its angle is 45 too)
const PADS = [
  '(pad "1" thru_hole oval (at 0 0 45) (size 1.7 2.4) (drill 1) (layers *.Cu *.Mask) (net 1 "A"))',
  '(pad "2" thru_hole rect (at 3 0 45) (size 1.7 2.4) (drill 1) (layers *.Cu *.Mask) (net 2 "B"))',
  '(pad "3" thru_hole rect (at 6 0 45) (size 1.7 1.7) (drill 1) (layers *.Cu *.Mask) (net 3 "C"))',
  '(pad "4" thru_hole oval (at -3 0 45) (size 1.2 2.4) (drill oval 0.6 1.6) (layers *.Cu *.Mask) (net 4 "D"))',
  '(pad "5" thru_hole rect (at 6 3 45) (size 2.5 1.7) (drill 1 (offset 0.5 0)) (layers *.Cu *.Mask) (net 5 "E"))',
];
const turned = (pads = PADS) =>
  kicad(
    `  (footprint "J:Turned" (layer "F.Cu") (at 15 15 45) (property "Reference" "J2")\n    ${pads.join('\n    ')})`,
  );
const build = async (text, o = {}) => {
  const k = clone(fromKicadPcb(text));
  return render({ outline: k.outline, thickness: 1.6, track: 0.2, parts: k.parts, nets: o.nets ? k.nets : {}, ...o });
};
const hole = (json, pin) =>
  json.find((e) => e.type === 'pcb_plated_hole' && e.port_hints?.[1] === `pin${pin}`) ?? assert.fail(`no pin ${pin}`);
// where KiCad puts a point of the part (its frame, y down) on the clone's board (centred, y up)
const onBoard = (x, y) => ({ x: x * c45 + y * c45, y: -(-x * c45 + y * c45) });

test('clone: through-hole pads on a part at 45° keep their shape and turn, a slot turning with its pad', async () => {
  const json = await build(turned());
  for (const [pin, w, h, corner] of [
    [1, 1.7, 2.4, 0.85], // an oval: round ends
    [2, 1.7, 2.4, 0],
    [3, 1.7, 1.7, 0], // square: not a ring
    [4, 1.2, 2.4, 0.6],
  ]) {
    const e = hole(json, pin);
    assert.equal(e.shape, 'rotated_pill_hole_with_rect_pad', `pin ${pin}`);
    near(e.rect_pad_width, w, `pin ${pin} width, before its turn`);
    near(e.rect_pad_height, h, `pin ${pin} height, before its turn`);
    near(e.rect_border_radius, corner, `pin ${pin} corners`);
    near(e.rect_ccw_rotation, 45, `pin ${pin} copper's turn`);
    near(e.hole_ccw_rotation, 45, `pin ${pin} hole's turn`);
  }
  const slot = hole(json, 4);
  assert.deepEqual([slot.hole_width, slot.hole_height], [0.6, 1.6], "the slot's sizes in its pad's frame");
  const round = hole(json, 2);
  assert.deepEqual([round.hole_width, round.hole_height], [1, 1], 'a round hole: a slot of no length');
  // each where KiCad has it
  const p2 = onBoard(3, 0);
  near(round.x, p2.x, 'pin 2 x');
  near(round.y, p2.y, 'pin 2 y');
});

test("clone: a hole set off its pad's centre, on a part at 45°, is drilled where KiCad drills it", async () => {
  const e = hole(await build(turned()), 5);
  // KiCad drills at the pad's place, and moves its copper by the offset turned with the pad
  const drill = onBoard(6, 3);
  near(e.x + e.hole_offset_x, drill.x, 'hole x');
  near(e.y + e.hole_offset_y, drill.y, 'hole y');
  near(e.hole_offset_x, -0.5 * c45, "offset x: the copper's 0.5 mm, turned 45°");
  near(e.hole_offset_y, -0.5 * c45, 'offset y');
});

test("clone: the clearance check measures a turned pad's real copper", async () => {
  // two long pads end to end along the turned part, 0.05 mm apart: drawn square to the board they were far apart
  const text = kicad(`  (footprint "J:Turned" (layer "F.Cu") (at 15 15 45) (property "Reference" "J2")
    (pad "1" thru_hole rect (at 0 -1.525 45) (size 1.2 3) (drill 0.6) (layers *.Cu *.Mask) (net 1 "A"))
    (pad "2" thru_hole rect (at 0 1.525 45) (size 1.2 3) (drill 0.6) (layers *.Cu *.Mask) (net 2 "B")))
  (footprint "J:Pins" (layer "F.Cu") (at 5 25) (property "Reference" "J3")
    (pad "1" thru_hole circle (at 0 0) (size 1.7 1.7) (drill 1) (layers *.Cu *.Mask) (net 1 "A"))
    (pad "2" thru_hole circle (at 2.54 0) (size 1.7 1.7) (drill 1) (layers *.Cu *.Mask) (net 2 "B")))`);
  const f = await checks(await build(text, { nets: true, autoroute: true }), { jlcpcb });
  const fail = f.find((x) => x.level === 'fail' && x.code === 'pcb.drc'); // (tscircuit's own words name the pins)
  assert.match(fail?.text ?? '', /J2\.pin1 and J2\.pin2 are too close \(clearance: 0\.05mm/);
});

test("clone: a turned slot is cut turned in the board's solid (the 3D view)", async () => {
  const json = await build(turned([PADS[3]])),
    e = hole(json, 4);
  const { board } = solids(json, { thickness: 1.6 });
  const pts = jscad.geometries.geom3
    .toPolygons(board)
    .flatMap((p) => p.vertices)
    .filter((v) => Math.hypot(v[0] - e.x, v[1] - e.y) < 1);
  // the slot runs along its pad's long side, turned 45°: 0.8 mm each way from its centre along (-1, 1), 0.3 across
  const along = (v) => Math.abs((-(v[0] - e.x) + (v[1] - e.y)) * c45),
    across = (v) => Math.abs((v[0] - e.x + (v[1] - e.y)) * c45);
  near(Math.max(...pts.map(along)), 0.8, "the slot's half length, along its turn", 1e-3);
  near(Math.max(...pts.map(across)), 0.3, "the slot's half width, across it", 1e-3);
});

test('clone: KiCad files carry each turned pad with its own sizes, its slot and its offset in its own frame', async () => {
  const files = await kicadFiles(await build(turned()), 't');
  const pcb = files['t.kicad_pcb'];
  const pad = (n) =>
    (pcb.match(new RegExp(`\\(pad "${n}" thru_hole[\\s\\S]*?\\(layers`)) ?? assert.fail(`pad ${n}`))[0];
  assert.match(pad(1), /thru_hole roundrect[\s\S]*\(roundrect_rratio 0\.5\)[\s\S]*\(size 1\.7 2\.4\)/);
  assert.match(pad(1), /\(at -?[\d.]+ -?[\d.]+ 45\)/, 'turned 45°');
  assert.match(pad(3), /thru_hole rect\s*\(at -?[\d.]+ -?[\d.]+ 45\)\s*\(size 1\.7 1\.7\)/, 'square, turned');
  assert.match(pad(4), /\(drill oval 0\.6 1\.6/, "the slot, in its pad's frame");
  // KiCad reads a drill offset in its pad's frame: the 0.5 mm along the pad's width, as the source has it
  assert.match(pad(5), /\(offset 0\.5 0\)/);
});

test("a part turned a quarter: KiCad's files have an off-centre hole's offset in its pad's frame", async () => {
  const json = await render({
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [
      {
        name: 'J1',
        x: 0,
        y: 0,
        layer: 'top',
        rotation: 90,
        courtyard: null,
        pads: [
          { pin: '1', x: 2, y: 1, hole: 1, outer: 1.7, rect: { w: 2.5, h: 1.7, corner: 0, offset: [-0.5, 0] } },
          { pin: '2', x: -3, y: 0, hole: 1, outer: 1.8 },
        ],
      },
    ],
    nets: {},
  });
  // the pad is laid square to the board (1.7 by 2.5), its hole 0.5 mm below its copper's centre: the copper is
  // 0.5 mm up from the hole, KiCad's y down
  const pcb = (await kicadFiles(json, 't'))['t.kicad_pcb'];
  assert.match(pcb, /\(pad "1" thru_hole rect\s*\(at [^)]*\)\s*\(size 1\.7 2\.5\)\s*\(drill 1\s*\(offset 0 -0\.5\)/);
  if (!kicadCli()) return;
  const drc = await kicadDrc(json);
  assert.deepEqual(
    drc.errors.map((x) => x.description),
    [],
    "KiCad's check: the ring as the design has it",
  );
});

test('fab files: the Gerber copper draws turned pads turned, and KiCad drills a turned slot along its turn', async () => {
  // no slot: the Gerber writer makes the files, each turned pad a region of its corners
  const plain = await fabFiles(await build(turned(PADS.slice(0, 3))), 't');
  assert.equal((plain['t.GTL'].match(/G36\*/g) || []).length, 3, 'three turned pads, three regions');
  if (!kicadCli()) return; // (a slot's fab files need KiCad)
  const fab = await fabFiles(await build(turned()), 't');
  const slot =
    fab['t-PTH.DRL'].match(/X(-?[\d.]+)Y(-?[\d.]+)G85X(-?[\d.]+)Y(-?[\d.]+)/) ?? assert.fail('no slot drilled');
  const [x0, y0, x1, y1] = slot.slice(1).map(Number);
  near(Math.abs(x1 - x0), Math.abs(y1 - y0), 'the slot runs at 45°', 2e-3);
  near(Math.hypot(x1 - x0, y1 - y0), 1, "the slot's run: 1.6 - 0.6", 2e-3);
  assert.ok((x1 - x0) * (y1 - y0) < 0, "along the pad's long side, turned: up to the left");
});

test("a part on the back at 30°: a turned through-hole pad's copper is the same shape as a surface pad's", async () => {
  const text = kicad(`  (footprint "J:Back" (layer "B.Cu") (at 15 15 30) (property "Reference" "J4")
    (pad "1" smd rect (at 3 0 30) (size 1.7 2.4) (layers "B.Cu" "B.Paste" "B.Mask") (net 1 "A"))
    (pad "2" thru_hole rect (at -3 0 30) (size 1.7 2.4) (drill 1) (layers *.Cu *.Mask) (net 2 "B")))`);
  const json = await build(text);
  const smd = json.find((e) => e.type === 'pcb_smtpad') ?? assert.fail('no surface pad');
  const th = hole(json, 2);
  // the surface pad's corners, from its centre; the plated pad's, from its turn
  const cx = smd.points.reduce((s, q) => s + q.x, 0) / 4,
    cy = smd.points.reduce((s, q) => s + q.y, 0) / 4;
  const t = (th.rect_ccw_rotation * Math.PI) / 180;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, v]) => {
    const x = (u * th.rect_pad_width) / 2,
      y = (v * th.rect_pad_height) / 2;
    return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
  });
  for (const q of smd.points)
    assert.ok(
      corners.some(([x, y]) => Math.hypot(q.x - cx - x, q.y - cy - y) < 1e-3),
      `a surface pad corner (${q.x - cx}, ${q.y - cy}) the plated pad has too`,
    );
});

test("a pad given rect.turn: its hole's offset turns with it, as its sides and slot do", async () => {
  const json = await render({
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [
      {
        name: 'J1',
        x: 0,
        y: 0,
        layer: 'top',
        rotation: 90,
        courtyard: null,
        pads: [
          {
            pin: '1',
            x: 2,
            y: 0,
            hole: 1,
            outer: 1.7,
            rect: { w: 2.5, h: 1.7, corner: 0, offset: [0.5, 0], turn: 30 },
          },
        ],
      },
    ],
    nets: {},
  });
  const e = json.find((x) => x.type === 'pcb_plated_hole') ?? assert.fail('no pad');
  near(e.rect_ccw_rotation, 120, "the pad's turn and its part's");
  // the hole 0.5 mm along the pad's width, turned with the pad (30°) and the part (90°)
  near(e.hole_offset_x, 0.5 * Math.cos((120 * Math.PI) / 180), 'offset x');
  near(e.hole_offset_y, 0.5 * Math.sin((120 * Math.PI) / 180), 'offset y');
});

// A chip's pad on the ground plane, which gets a via 1 mm to its right where there is room, and a plated pad of no net
// beside that place: turned by deg, its centre at (x, y) from the via's place
const planeVia = async (deg, rect, x, y) => {
  const json = await render({
    center: { x: 0, y: 0 },
    width: 30,
    height: 30,
    thickness: 1.6,
    track: 0.25,
    layers: 4,
    parts: [
      {
        name: 'U1',
        x: 0,
        y: 0,
        layer: 'top',
        courtyard: null,
        pads: [{ pin: '1', hint: '1', smd: true, x: 0, y: 0, w: 1, h: 1 }],
      },
      {
        name: 'J1',
        x: 1 + x,
        y,
        layer: 'top',
        courtyard: null,
        pads: [{ pin: '1', x: 0, y: 0, hole: 0.6, outer: 1.2, rect: { ...rect, turn: deg } }],
      },
    ],
    nets: {},
    planes: { GND: { layer: 'inner1', pins: ['U1.1'] } },
  });
  const vias = json.filter((e) => e.type === 'pcb_via'),
    { pts, r } = copperShape(json.find((e) => e.type === 'pcb_plated_hole'));
  assert.equal(vias.length, 1, 'one via for the plane');
  const [v] = vias;
  assert.ok(!within(pts, v.x, v.y), "the via's middle is off the pad");
  return { via: v, gap: toEdge(pts, v.x, v.y) - r - v.outer_diameter / 2 };
};
for (const [what, deg, rect] of [
  ['a square pad', 0, { w: 1.7, h: 1.7, corner: 0 }],
  ['a square pad turned 45 degrees', 45, { w: 1.7, h: 1.7, corner: 0 }],
  ['a long pad', 0, { w: 1.2, h: 3, corner: 0 }],
  ['a long pad turned 30 degrees', 30, { w: 1.2, h: 3, corner: 0 }],
])
  test(`a plane's via keeps the board's gap from the corners of ${what} (#1174)`, async () => {
    // the pad's corner 0.5 mm from the middle of the via's first place, pointing at it: 0.1 mm from its copper
    const half = Math.hypot(rect.w, rect.h) / 2,
      to = (deg * Math.PI) / 180 - Math.atan2(rect.h, rect.w);
    const { gap } = await planeVia(deg, rect, (half + 0.5) * Math.cos(to), (half + 0.5) * Math.sin(to));
    assert.ok(gap >= 0.2 - 1e-6, `${gap} mm from the pad's copper, and the board's gap is 0.2 mm`);
  });

test("a plane's via beside an oval pad stays where it was: the pad's round end is no corner", async () => {
  // the oval's round end is 0.38 mm from the via's copper; the corner of a box round the oval would be 0.13 mm from it
  const { via, gap } = await planeVia(0, { w: 1.2, h: 3 }, 0.95, 1.9);
  near(via.x, 1, "the via's first place, x");
  near(via.y, 0, "the via's first place, y");
  near(gap, 0.3793, "the gap to the oval's round end", 1e-3);
});
