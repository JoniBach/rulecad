// Two gaps left in the hole check (issue #807). A plated hole inside a surface pad of its own pin (a chip's thermal
// via) is held to the fab's smallest via hole and via pad, but only a round hole in a round pad was: a slot, or a hole
// in a rectangular or oval pad, has no hole_diameter or outer_diameter, so the comparison read figures that were not
// there and always passed. And in a pad drawn as an outline that is not convex (an L, a notch), a slot's ring was
// measured only at the slot's two ends, so the copper's narrowest place beside the slot's middle was missed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, checks } from '@rulecad/pcb';
import { leastCopper, ringOf } from '../board-shape.mjs';
import { absClose } from '../../../test/assert.mjs';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
const said = (f) => f.map((x) => `${x.level} ${x.code}: ${x.text}`).join(' | ');
// a 20 mm board with a chip: a 3 mm surface pad for its pin 9 and, inside it, the plated pad given for the same pin
const inPad = (pad) =>
  render({
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [
      {
        name: 'U1',
        ftype: 'simple_chip',
        x: 0,
        y: 0,
        layer: 'top',
        courtyard: null,
        pads: [
          { pin: 'pin9', smd: true, hint: '9', x: 0, y: 0, w: 3, h: 3 },
          { pin: 'pin9', x: 0, y: 0, ...pad },
        ],
      },
    ],
    nets: {},
    join_pads: false,
  });
const viaSize = (f) => f.find((x) => x.code === 'pcb.via.size');

test("a slotted via in a rectangular pad, its slot under the fab's via hole, fails the via check", async () => {
  // a 0.8 x 0.1 mm slot in a 1.2 x 0.6 mm rectangular pad: a 0.1 mm drill, under JLCPCB's 0.15 mm via hole
  const bad = await checks(await inPad({ hole: 0.1, rect: { w: 1.2, h: 0.6, corner: 0, slot: [0.8, 0.1] } }), {
    jlcpcb,
  });
  const f = viaSize(bad);
  assert.equal(f?.level, 'fail', `a via size failure (the check said: ${said(bad)})`);
  assert.deepEqual(f.values, { vias: 1, hole: 0.1, pad: 0.6, via_hole: jlcpcb.via_hole, via_pad: jlcpcb.via_pad });
  // (the same slot 0.3 mm wide is a via the fab makes: its 0.15 mm ring is counted as a via's)
  const good = await checks(await inPad({ hole: 0.3, rect: { w: 1.2, h: 0.6, corner: 0, slot: [0.8, 0.3] } }), {
    jlcpcb,
  });
  assert.equal(viaSize(good), undefined, `no via size failure (the check said: ${said(good)})`);
  const ring = good.find((x) => x.code === 'pcb.ring');
  assert.deepEqual([ring?.level, ring?.values.vias, ring?.values.via_ring], ['pass', 1, 0.15], said(good));
});

test("a round via in a rectangular or an oval pad narrower than the fab's via pad fails the via check", async () => {
  for (const [what, rect] of [
    ['a rectangular pad', { w: 1, h: 0.2, corner: 0 }],
    ['an oval pad', { w: 1, h: 0.2 }],
  ]) {
    const bad = await checks(await inPad({ hole: 0.15, rect }), { jlcpcb });
    const f = viaSize(bad);
    assert.equal(f?.level, 'fail', `${what}: a via size failure (the check said: ${said(bad)})`);
    assert.deepEqual([f.values.hole, f.values.pad, f.values.via_pad], [0.15, 0.2, jlcpcb.via_pad], what);
  }
});

test("a via's pad is sized by its smallest copper width, whatever its shape", () => {
  assert.equal(leastCopper({ type: 'pcb_via', outer_diameter: 0.6 }), 0.6);
  assert.equal(leastCopper({ type: 'pcb_plated_hole', shape: 'circle', outer_diameter: 0.7 }), 0.7);
  assert.equal(leastCopper({ type: 'pcb_plated_hole', shape: 'pill', outer_width: 3, outer_height: 1 }), 1);
  assert.equal(leastCopper({ type: 'pcb_plated_hole', shape: 'oval', outer_width: 0.4, outer_height: 2 }), 0.4);
  const rect = { type: 'pcb_plated_hole', shape: 'pill_hole_with_rect_pad', rect_pad_width: 1.2, rect_pad_height: 0.6 };
  assert.equal(leastCopper(rect), 0.6);
  // an outline: the narrowest way across it, here a 4 x 1 mm bar lying at 45 degrees (2.5 x 2.5 mm by its bounds)
  const k = Math.SQRT1_2,
    bar = [
      [-2, -0.5],
      [2, -0.5],
      [2, 0.5],
      [-2, 0.5],
    ].map(([x, y]) => ({ x: (x - y) * k, y: (x + y) * k }));
  absClose(leastCopper({ type: 'pcb_plated_hole', shape: 'hole_with_polygon_pad', pad_outline: bar }), 1, 1e-9, 'bar');
  assert.equal(leastCopper({ type: 'pcb_plated_hole', shape: 'circle' }), undefined, 'no size: nothing to compare');
});

// A slot in a pad drawn as an outline, as Circuit JSON gives one (pcb's own parts make none): the pad's outline about
// its place, the slot 0.2 mm wide with its middle at (1.35, 1.35), lying from (0.45, 2.25) down to (2.25, 0.45)
const SQUARE = [
  { x: 0, y: 0 },
  { x: 4, y: 0 },
  { x: 4, y: 4 },
  { x: 0, y: 4 },
];
// (the square with its top right quarter cut away: an L, whose inner corner at (1.5, 1.5) points at the slot's middle)
const L = [
  { x: 0, y: 0 },
  { x: 4, y: 0 },
  { x: 4, y: 1.5 },
  { x: 1.5, y: 1.5 },
  { x: 1.5, y: 4 },
  { x: 0, y: 4 },
];
const slotIn = (pad_outline, more) => ({
  type: 'pcb_plated_hole',
  pcb_plated_hole_id: 'slot_in_outline',
  shape: 'hole_with_polygon_pad',
  hole_shape: 'pill',
  hole_width: 0.2 + 1.8 * Math.SQRT2,
  hole_height: 0.2,
  hole_ccw_rotation: -45,
  hole_offset_x: 1.35,
  hole_offset_y: 1.35,
  pad_outline,
  x: -2,
  y: -2,
  layers: ['top', 'bottom'],
  port_hints: ['unnamed_platedhole1', 'pin1'],
  ...more,
});

test("a slot's ring in an L-shaped pad is measured where the pad's inner corner comes nearest, mid-way along the slot", () => {
  // at the slot's ends the copper reaches 0.45 mm (a 0.35 mm ring); beside its middle the L's inner corner is
  // 0.15 x √2 mm from the slot's middle line: a ring of 0.15 x √2 - 0.1 = 0.1121 mm
  absClose(ringOf(slotIn(L)), 0.15 * Math.SQRT2 - 0.1, 1e-9, 'the ring at the inner corner');
  absClose(ringOf(slotIn(SQUARE)), 0.35, 1e-9, 'in the whole square: the ring at its ends, as before');
});

test('an outline that gives a point twice, or ends on the point it began at, is measured the same', () => {
  // (the inner corner given twice; and the outline begun and ended at it)
  for (const [what, outline] of [
    ['the inner corner twice', [...L.slice(0, 4), L[3], ...L.slice(4)]],
    ['begun and ended at the inner corner', [...L.slice(3), ...L.slice(0, 4)]],
  ])
    absClose(ringOf(slotIn(outline)), 0.15 * Math.SQRT2 - 0.1, 1e-9, what);
});

test("a via in a turned outline drawn to the fab's smallest via pad is not failed by a rounding", async () => {
  const bare = await render({ center: { x: 0, y: 0 }, width: 20, height: 20, thickness: 1.6, track: 0.25, nets: {} });
  const w = jlcpcb.via_pad / 2;
  const at = (deg) => {
    const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    return [
      [-1, -w],
      [1, -w],
      [1, w],
      [-1, w],
    ].map(([x, y]) => ({ x: x * c - y * s, y: x * s + y * c }));
  };
  const pads = Array.from({ length: 90 }, (_, deg) => slotIn(at(deg)));
  const under = pads.find((e) => leastCopper(e) < jlcpcb.via_pad);
  assert.ok(under, 'some turn comes out a rounding under the figure');
  const via = { ...under, hole_shape: 'circle', hole_diameter: jlcpcb.via_hole, hole_offset_x: 0, hole_offset_y: 0 };
  delete via.hole_width;
  delete via.hole_height;
  // (a surface pad of the same pin round it, so the hole is a via in a pad)
  const pad = { type: 'pcb_smtpad', shape: 'rect', x: -2, y: -2, width: 4, height: 4, layer: 'top', port_hints: ['1'] };
  const found = await checks([...bare, { ...pad, pcb_smtpad_id: 'around' }, via], { jlcpcb });
  assert.equal(viaSize(found), undefined, `no via size failure (the check said: ${said(found)})`);
  const small = { ...via, hole_diameter: jlcpcb.via_hole - 0.01 };
  const bad = await checks([...bare, { ...pad, pcb_smtpad_id: 'around' }, small], { jlcpcb });
  assert.equal(viaSize(bad)?.level, 'fail', `a hole 0.01 mm under still fails (the check said: ${said(bad)})`);
});

test("the board check fails that thin ring, and passes the same slot in the pad's whole square", async () => {
  const bare = await render({ center: { x: 0, y: 0 }, width: 20, height: 20, thickness: 1.6, track: 0.25, nets: {} });
  const ringFinding = (f) => f.find((x) => x.code === 'pcb.ring');
  const bad = await checks([...bare, slotIn(L)], { jlcpcb });
  assert.equal(ringFinding(bad)?.level, 'fail', `a ring failure (the check said: ${said(bad)})`);
  assert.deepEqual(ringFinding(bad).values, { holes: 1, vias: 0, ring: 0.1121 });
  const good = await checks([...bare, slotIn(SQUARE)], { jlcpcb });
  assert.deepEqual(
    [ringFinding(good)?.level, ringFinding(good)?.values.plated_ring],
    ['pass', 0.35],
    `a ring pass (the check said: ${said(good)})`,
  );
});

test('a slot whose middle crosses a notch in its pad breaks out of the pad, though both its ends are in copper', () => {
  // the square with a notch 0.4 mm wide cut in from its right side along the line the slot's middle lies on
  const k = 0.2 * Math.SQRT1_2,
    notched = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 - 2 * k },
      { x: 1.2 + k, y: 1.2 - k },
      { x: 1.2 - k, y: 1.2 + k },
      { x: 4 - 2 * k, y: 4 },
      { x: 0, y: 4 },
    ];
  // (the slot's middle is 0.2 mm from the notch's sides, out of the copper, and the slot reaches 0.1 mm further)
  absClose(ringOf(slotIn(notched)), -0.3, 0.01, "no ring: the slot's side is out of the copper");
  // (a round hole at the slot's place, clear of the notch, keeps its ring: only the slot crosses)
  const round = {
    ...slotIn(notched),
    hole_shape: 'circle',
    hole_diameter: 0.2,
    hole_offset_x: 0.45,
    hole_offset_y: 2.25,
  };
  delete round.hole_width;
  delete round.hole_height;
  absClose(ringOf(round), 0.35, 1e-9, 'a round hole near the left side');
});

// A mounting hole as KiCad draws one with a land (issue #1159): a 3.2 mm hole in a 3.6 mm plated pad, and bare copper of
// its own pin over it, 6 mm across, on the sides named
const mounting = (lands, more = {}) =>
  render({
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [
      {
        name: 'H1',
        x: 0,
        y: 0,
        layer: 'top',
        courtyard: null,
        pads: [
          { pin: '1', x: 0, y: 0, hole: 3.2, outer: 3.6, ...more },
          ...lands.map((land) => ({ pin: '1', hint: '1', smd: true, x: 0, y: 0, w: 6, h: 6, paste: false, ...land })),
        ],
      },
    ],
    nets: {},
  });
const ringSaid = async (json) => {
  const f = await checks(json, { jlcpcb }),
    ring = f.find((x) => x.code === 'pcb.ring');
  assert.ok(ring, `a ring finding (the check said: ${said(f)})`);
  return [ring.level, ring.values.plated_ring ?? ring.values.ring];
};
const ROUND = { circle: true },
  BACK = { ...ROUND, other_side: true };

test("a mounting hole's ring is counted with the bare land on each side, by the side with less (#1159)", async () => {
  assert.deepEqual(await ringSaid(await mounting([])), ['warn', 0.2], 'no land: the plated pad alone');
  assert.deepEqual(await ringSaid(await mounting([ROUND, BACK])), ['pass', 1.4], 'a land on each side');
  // a land on one side alone does not help the other, whichever side it is on
  assert.deepEqual(await ringSaid(await mounting([ROUND])), ['warn', 0.2], "a land on the part's side alone");
  assert.deepEqual(await ringSaid(await mounting([BACK])), ['warn', 0.2], 'a land on the other side alone');
  // two lands on one side are one side still
  assert.deepEqual(await ringSaid(await mounting([ROUND, {}])), ['warn', 0.2], 'two lands on one side');
  // the side with less copper is the ring: a land 3.8 mm across on the back leaves 0.3 mm there
  assert.deepEqual(await ringSaid(await mounting([ROUND, { ...BACK, w: 3.8, h: 3.8 }])), ['pass', 0.3], 'less behind');
  // a land set off the hole counts for its copper where that is thinnest: 1 mm to one side leaves 0.4 mm on the other
  const off = [ROUND, BACK].map((land) => ({ ...land, x: 1 }));
  assert.deepEqual(await ringSaid(await mounting(off)), ['pass', 0.4], 'lands off the hole');
});

test('a land does not hide a hole with no copper of its own, and a thin one still fails', async () => {
  // no plated pad round the hole to speak of (KiCad allows a pad as wide as its drill): the lands are its ring
  assert.deepEqual(await ringSaid(await mounting([ROUND, BACK], { outer: 3.2 })), ['pass', 1.4]);
  assert.deepEqual(await ringSaid(await mounting([ROUND], { outer: 3.2 })), ['fail', 0], 'no copper on the back');
  const thin = { ...ROUND, w: 3.5, h: 3.5 };
  assert.deepEqual(
    await ringSaid(await mounting([thin, { ...thin, other_side: true }], { outer: 3.2 })),
    ['fail', 0.15],
    'lands of 0.15 mm',
  );
});
