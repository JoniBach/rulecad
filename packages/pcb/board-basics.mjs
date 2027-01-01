// What circuit.mjs's modules share about a board as given: its parts' pads turned and mirrored, the sizes of holes and
// pads, the fab's least sizes, and checkBoard, which refuses a board described wrongly before anything is built.
import { rowCrossings } from '@rulecad/fea/geom';
import { traceNets, turnOf } from './geometry.mjs';
import {
  above0,
  from0,
  given,
  isNum,
  keptWith,
  listOf,
  mapOf,
  maybe,
  MODEL,
  named,
  num,
  object,
  oneOf,
  pair,
  point,
  pointOrPoints,
  refuse,
  text,
  whole,
  word,
} from './given.mjs';

export const SUB = 'subcircuit_source_group_0';
/**
 * The narrowest drill a hole needs, in mm: a round hole's (or a via's) diameter, a slot's or a rectangular hole's
 * smaller side. A slot 4 mm long and 0.1 mm wide is a 0.1 mm drill to the fab, whichever way it lies. undefined for a
 * hole with no size.
 * @param {{ hole_diameter?: number, hole_width?: number, hole_height?: number }} e @returns {number | undefined}
 */
export const leastDrill = (e) =>
  e.hole_diameter ??
  (e.hole_width != null && e.hole_height != null ? Math.min(e.hole_width, e.hole_height) : e.hole_width);

// Solder paste: each side of an SMD pad's opening (of the pad's own shape: paste.mjs) this share of the pad's (an aperture about 10% smaller than its pad, as
// stencil guides give for ordinary pads: 81% of the area; 0.7, tscircuit's, left 49%)
export const PASTE = 0.9;
// Quarter turns, counter-clockwise, as exact cosines and sines (no rounding error in pad positions)
const QUARTER = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] };
export function quarter(r = 0, field = 'rotation') {
  const t = QUARTER[((Number(r) % 360) + 360) % 360];
  if (!t)
    refuse(
      'pcb.input',
      `a part's rotation is ${typeof r === 'object' ? whole(r) : String(r)}°: boards take 0, 90, 180 or 270`,
      { field, got: r },
    );
  return t;
}
// The board's manufacturing minimums (mm): tscircuit's defaults, within what common fabs make. The router keeps to them.
export const FAB_MINIMUMS = {
  min_trace_width: 0.1,
  min_via_hole_diameter: 0.2,
  min_via_pad_diameter: 0.3,
  min_via_hole_edge_to_via_hole_edge_clearance: 0.1,
  min_trace_to_hole_edge_clearance: 0.2,
  min_trace_to_pad_edge_clearance: 0.1,
  min_pad_edge_to_pad_edge_clearance: 0.1,
  min_plated_hole_drill_edge_to_drill_edge_clearance: 0.15,
  min_board_edge_clearance: 0.2,
};

/**
 * A board's centre and size from its outline's corners (where a board gives a centre, width or height, it wins).
 * @param {{ x: number, y: number }[]} points the outline @returns {{ center: { x: number, y: number }, width: number, height: number }}
 */
export function outlineBox(points) {
  given('outlineBox', 'points', points, listOf(point, 'a list of points ({ x, y }, in mm)', 1));
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  return { center: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, width: x1 - x0, height: y1 - y0 };
}
/**
 * The old name of outlineBox, kept for one release (#490): @rulecad/fea/geom's and @rulecad/printcheck's bounds give
 * the lowest and highest corners ({ lo, hi }), where this gives a centre, a width and a height, so this one is outlineBox.
 * @deprecated use outlineBox
 * @type {typeof outlineBox}
 */
export const bounds = outlineBox;

// A polygon as horizontal strips step tall (each the span of the polygon across its middle): boxes a router can use
export function strips(points, step) {
  const ys = points.map((q) => q.y),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys),
    out = [];
  for (let y = y0; y < y1; y += step) {
    const mid = Math.min(y + step / 2, y1),
      xs = rowCrossings(
        points.map((q) => [q.x, q.y]),
        mid,
      );
    for (let k = 0; k + 1 < xs.length; k += 2)
      out.push({
        x: (xs[k] + xs[k + 1]) / 2,
        y: y + Math.min(step, y1 - y) / 2,
        w: xs[k + 1] - xs[k],
        h: Math.min(step, y1 - y),
      });
  }
  return out;
}

// An SMD pad's box: a rectangle's own, a polygon's bounds
export function smtBounds(e) {
  if (e.shape === 'circle') return { x: e.x, y: e.y, w: e.radius * 2, h: e.radius * 2 };
  if (e.shape !== 'polygon') return { x: e.x, y: e.y, w: e.width, h: e.height };
  const xs = e.points.map((q) => q.x),
    ys = e.points.map((q) => q.y),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

// ---- what is read further on, held to its kind by checkBoard, so that a wrong value is refused by its name and not
// met as a JavaScript error half way through building. (checkBoard's own refusals come first, in the words they always
// had)
const PIN = {
  is: "a part and its pin, ['U1', 'pin1']",
  ok: (v) => Array.isArray(v) && v.length === 2 && v.every(named.ok),
};
const TRACE = object(
  {
    from: PIN,
    to: PIN,
    width: above0,
    layer: maybe(word),
    path: maybe({ is: 'a list of points', ok: Array.isArray }),
  },
  'a track, { from, to, width, path }',
);
const BAR = object({ rect: object({ x: num, y: num, w: num, h: num }) }, 'a bar, { rect }, or a label');
const LABEL = object(
  {
    text: { is: 'text', ok: (v) => typeof v === 'string' || isNum(v) },
    x: num,
    y: num,
    size: maybe(num),
    rotation: maybe(num),
    to: maybe(pointOrPoints),
  },
  'a label, { text, x, y, size }, or a bar, { rect }',
);
const PART = object({
  name: maybe({ is: 'a name', ok: (v) => typeof v === 'string' || isNum(v) }),
  layer: maybe(oneOf('top', 'bottom')),
  footprint: maybe({ is: "a standard footprint's name ('0603', 'soic8')", ok: (v) => typeof v === 'string' }),
  courtyard: maybe(object({ w: above0, h: above0, x: maybe(num), y: maybe(num), turn: maybe(num) })),
  body: maybe(object({ w: above0, h: above0, x: maybe(num), y: maybe(num) })),
  sch: maybe(object({ pinLabels: maybe(mapOf(maybe(text), 'the labels by pin, { pin1: label }')) })),
  model: maybe(MODEL),
});
// a pad's copper by its points, [x, y]: three or more, round some copper
const COPPER = {
  is: 'a list of points, [x, y], round its copper',
  ok: (v) => Array.isArray(v) && v.length > 2 && v.every(pair.ok) && round(v) > 1e-9,
};
const round = (v) => {
  const next = (i) => v[(i + 1) % v.length];
  return Math.abs(v.reduce((sum, [x, y], i) => sum + x * next(i)[1] - next(i)[0] * y, 0)) / 2;
};
const SLOT = { is: "a slot's size, [w, h], each above 0", ok: (v) => pair.ok(v) && v[0] > 0 && v[1] > 0 };
const RECT = object({
  offset: maybe(pair),
  slot: maybe(SLOT),
  corner: maybe(from0),
  turn: maybe(num),
});
const yesNo = { is: 'true or false', ok: (v) => typeof v === 'boolean' };
const padShape = (p) => ({
  pin: word,
  hint: maybe(named),
  ...(p?.points
    ? { points: COPPER }
    : p?.smd
      ? { w: above0, h: above0, corner: maybe(from0) }
      : { hole: above0, rect: maybe(RECT) }),
  ...(p?.points || p?.smd ? { paste: maybe(yesNo), other_side: maybe(yesNo) } : {}),
});
const PINS = listOf(word, "a list of pins (['U1.GND', 'J1.1'])"),
  sizes = (shape, ...keys) => Object.fromEntries(keys.map((k) => [k, maybe(shape)]));
// a hole goes through: its diameter is above 0, and so are a slot's two sizes
const HOLES = maybe(
  listOf({
    ...object({}),
    fields: (h) => ({ d: h?.slot ? maybe(above0) : above0, slot: maybe(SLOT), turn: maybe(num) }),
  }),
);
const REST = object({
  // (true or false: no nets here, as a board without them)
  nets: maybe({
    ...mapOf({ is: 'a list of pins, or { pins, width }', ok: (v) => v != null && typeof v === 'object' }),
    ok: (v) => typeof v === 'boolean' || (typeof v === 'object' && !Array.isArray(v)),
  }),
  planes: maybe(mapOf(object({ layer: word, pins: PINS }, 'a plane, { layer, pins }'))),
  copper: maybe(keptWith()),
  holes: HOLES,
  route_via: maybe(object({ pad: above0, hole: above0 })),
  fab: maybe(object(sizes(num, 'track_min', 'gap_min', 'annular_min'))),
  pipeline: maybe(word),
  ...sizes(num, 'thickness', 'track', 'clearance', 'effort', 'neck', 'track_gap', 'via_hole_gap'),
  ...sizes(num, 'plane_clearance', 'plane_edge', 'silk_line', 'silk_text'),
  ...sizes(above0, 'via_pad', 'via_hole', 'plane_track'),
});
const LISTS = {
  parts: 'a list of parts',
  holes: 'a list of holes ({ x, y, d }, or { x, y, slot: [w, h], turn })',
  traces: 'a list of tracks ({ from, to, width, path })',
  silk: 'a list of silkscreen ({ rect } or { text, x, y, size }), or an empty one',
};
// a part's own values, and its pads', where a standard footprint does not give them
function partGiven(who, field, part) {
  given(who, field, part, PART);
  given(who, `${field}.holes`, part.holes, HOLES);
  if (part.footprint) return;
  if (!part.pads)
    refuse('pcb.input', `${who}: give it pads, or a standard footprint's name (footprint: '0603')`, {
      field: `${field}.pads`,
      got: part.pads,
    });
  part.pads.forEach((p, i) =>
    given(`${who}, pad ${p?.pin ?? i + 1}`, `${field}.pads[${i}]`, p, object(padShape(p), 'a pad, { pin, x, y, ... }')),
  );
}
// a board's nets and planes, and its sizes
function restGiven(board) {
  // (left out, a board has none of them)
  for (const k of ['parts', 'silk'])
    if (k in board) given('the board', `board.${k}`, board[k], { is: LISTS[k], ok: Array.isArray });
  given('the board', 'board', board, REST);
  for (const [net, spec] of Object.entries(board.nets ?? {}))
    given(
      `net ${net}`,
      `board.nets.${net}`,
      spec,
      Array.isArray(spec) ? PINS : object({ pins: PINS, width: maybe(num) }, 'a list of pins, or { pins, width }'),
    );
}

// A board refused before anything is built, in plain words, where it has no size or a place that isn't a number (a
// mistake that would otherwise surface far away, as "reading toFixed" or "Illegal Parameters")
export function checkBoard(board) {
  if (board == null || typeof board !== 'object' || Array.isArray(board))
    refuse(
      'pcb.input',
      `the board is an object ({ center, width, height, thickness, parts, ... }), not ${whole(board)}`,
      { field: 'board', got: board },
    );
  // (what: the thing in words; field: where the board has it)
  const place = (what, field, at) => {
    for (const [k, n] of Object.entries(at))
      if (!isNum(n))
        refuse('pcb.input', `${what}: ${k} is ${whole(n)}, and it must be a number, in mm`, {
          field: `${field}.${k}`,
          got: n,
        });
  };
  // the lists a board holds, each a list where it gives one
  const listed = (k, is) => given('the board', `board.${k}`, board[k], maybe({ is, ok: Array.isArray }));
  // a plated pad's copper: a round pad's outer, or a rectangle or oval (rect: { w, h }), or both; with neither, or one
  // not a size, the part's place on the board would be NaN (issue #805)
  const size = (n) => isNum(n) && n > 0;
  const copperSize = (what, field, p) => {
    const outer = { field: `${field}.outer`, got: p.outer };
    if (p.rect == null && p.outer == null)
      refuse(
        'pcb.input',
        `${what}: a plated pad needs the size of its copper: outer (a round pad's diameter, in mm) or rect: { w, h } (a rectangular or oval pad)`,
        outer,
      );
    if (p.castellated && p.outer == null)
      refuse(
        'pcb.input',
        `${what}: a castellated pad (a half hole on the board's edge) needs outer, its round copper's diameter in mm, which says where tracks join it`,
        outer,
      );
    if (p.outer != null && !size(p.outer))
      refuse('pcb.input', `${what}: its outer is ${whole(p.outer)}, and it must be a number above 0, in mm`, outer);
    if (p.rect != null)
      for (const k of ['w', 'h'])
        if (!size(p.rect?.[k]))
          refuse(
            'pcb.input',
            `${what}: its rect's ${k} is ${whole(p.rect?.[k])}, and it must be a number above 0, in mm (rect: { w, h } is the pad's copper)`,
            { field: `${field}.rect.${k}`, got: p.rect?.[k] },
          );
  };
  if (board.outline) {
    if (!Array.isArray(board.outline))
      refuse('pcb.input', 'the board outline is a list of points ({ x, y }, in mm)', {
        field: 'board.outline',
        got: board.outline,
      });
    board.outline.forEach((q, i) =>
      place(`the board outline's point ${i + 1}`, `board.outline[${i}]`, { x: q?.x, y: q?.y }),
    );
  } else {
    for (const k of ['width', 'height'])
      if (!(isNum(board[k]) && board[k] > 0))
        refuse(
          'pcb.input',
          `the board needs a size: its ${k} is ${whole(board[k])}, and it must be a number above 0, in mm (or give an outline, a list of points)`,
          { field: `board.${k}`, got: board[k] },
        );
    if (board.center == null || typeof board.center !== 'object')
      refuse('pcb.input', `the board needs its centre: center is ${whole(board.center)}, and it is { x, y }, in mm`, {
        field: 'board.center',
        got: board.center,
      });
    place("the board's centre", 'board.center', { x: board.center.x, y: board.center.y });
  }
  for (const [k, is] of Object.entries(LISTS)) listed(k, is);
  (board.parts || []).forEach((part, i) => {
    const who = `part ${part?.name ?? '(no name)'}`,
      at = `board.parts[${i}]`;
    place(who, at, { x: part?.x, y: part?.y });
    for (const k of ['pads', 'holes'])
      given(who, `${at}.${k}`, part[k], maybe({ is: `a list of ${k}`, ok: Array.isArray }));
    (part.pads || []).forEach((p, j) => {
      const what = `${who}, pad ${p?.pin ?? j + 1}`,
        field = `${at}.pads[${j}]`;
      place(what, field, { x: p?.x, y: p?.y });
      if (p && !p.smd && !p.points) copperSize(what, field, p);
    });
    (part.holes || []).forEach((h, j) => place(`${who}, hole ${j + 1}`, `${at}.holes[${j}]`, holeNumbers(h)));
  });
  (board.holes || []).forEach((h, i) => place(`the board's hole ${i + 1}`, `board.holes[${i}]`, holeNumbers(h)));
  (board.traces || []).forEach((t, i) => {
    given(`trace ${i + 1}`, `board.traces[${i}]`, t, TRACE);
    (t.path || []).forEach((q, j) =>
      place(`trace ${i + 1}, its point ${j + 1}`, `board.traces[${i}].path[${j}]`, { x: q?.x, y: q?.y }),
    );
  });
  // silkscreen goes on the top or the bottom (unset: the top); any other layer is plotted by no Gerber, so the label
  // would pass the checks and be missing from the board the fab makes (issue #858)
  (board.silk || []).forEach((s, i) => {
    if (s?.layer != null && s.layer !== 'top' && s.layer !== 'bottom')
      refuse(
        'pcb.input',
        `the board's silkscreen ${i + 1} (${s.rect ? 'a bar' : typeof s.text === 'string' ? whole(s.text) : JSON.stringify(whole(s.text))}): its layer is ${whole(s.layer)}, and it must be 'top' or 'bottom' (or left out, for the top)`,
        { field: `board.silk[${i}].layer`, got: s.layer },
      );
    given(`the board's silkscreen ${i + 1}`, `board.silk[${i}]`, s, s?.rect ? BAR : LABEL);
  });
  (board.parts || []).forEach((part, i) => partGiven(`part ${part.name ?? '(no name)'}`, `board.parts[${i}]`, part));
  restGiven(board);
}

// The numbers a hole must have: its place and its diameter, which a slot may leave out
const holeNumbers = (h) => ({ x: h?.x, y: h?.y, ...(h?.slot && h.d === undefined ? {} : { d: h?.d }) });
/**
 * A board's or a part's unplated hole as the fab drills it, as Circuit JSON has it: round, or a slot, its two sizes and
 * its turn on the board (hole_diameter: its narrow side, the drill's own size). A slot with a diameter and no turn is
 * from a rule set read before its turn was: a round hole as wide as the slot is long, as it was drilled then.
 * @param {{ d?: number, slot?: number[], turn?: number }} h @param {number} [rotation] its part's turn @param {number}
 *   [mirror] -1 for a part on the bottom
 */
export function drillOf(h, rotation = 0, mirror = 1) {
  if (!h.slot || (h.turn == null && h.d !== undefined)) return { hole_shape: 'circle', hole_diameter: h.d };
  const [w, k] = h.slot;
  if (w === k) return { hole_shape: 'circle', hole_diameter: w };
  return {
    hole_shape: 'rotated_pill',
    hole_diameter: Math.min(w, k),
    hole_width: w,
    hole_height: k,
    ccw_rotation: turnOf(mirror * ((h.turn ?? 0) + rotation)) % 180, // (half a turn leaves it as it was)
  };
}

// A plated pad turned on its part (rect.turn, degrees: not a quarter turn, as a clone's part at 45° has them), as Circuit
// JSON's turned pad: its rectangle and its hole (a slot, or a round hole as a slot of no length) turned together, by its
// own turn and the part's (mirrored on the bottom); its sides, slot and hole's offset as the pad gives them, before its
// turn, the offset then turned with the pad and the part. at and mirror: the part's (circuitJson's)
export function turnedPad(p, part, at, mirror) {
  const deg = turnOf(mirror * (p.rect.turn + (part.rotation ?? 0))),
    t = (p.rect.turn * Math.PI) / 180,
    o0 = at(0, 0),
    [ox, oy] = p.rect.offset ?? [0, 0],
    o1 = at(ox * Math.cos(t) - oy * Math.sin(t), ox * Math.sin(t) + oy * Math.cos(t)),
    [hw, hh] = p.rect.slot ?? [p.hole, p.hole];
  return {
    shape: 'rotated_pill_hole_with_rect_pad',
    hole_shape: 'rotated_pill',
    hole_width: hw,
    hole_height: hh,
    hole_ccw_rotation: deg,
    pad_shape: 'rect',
    rect_pad_width: p.rect.w,
    rect_pad_height: p.rect.h,
    rect_border_radius: Math.min(p.rect.corner ?? Infinity, p.rect.w / 2, p.rect.h / 2), // (unset: round ends, an oval)
    rect_ccw_rotation: deg,
    hole_offset_x: Math.round((o1.x - o0.x) * 1e6) / 1e6,
    hole_offset_y: Math.round((o1.y - o0.y) * 1e6) / 1e6,
  };
}

// A plated pad's copper as a box square to the board, for its part's box: its round outer where it gives one, else its
// rectangle (turned with the pad and its part, as turnedPad turns it; a quarter turn of the part swaps its sides).
// Issue #805: a rect pad with no outer made the part's place NaN. Where a pad gives both and its rectangle is the
// larger (a USB-C socket's slotted legs, the macropad's long module pads), outer still sets the box: measuring the
// rectangle there moves those parts' places, and with them the thin module's routed copper, so it waits for a re-route
// of the module. at, mirror and size: the part's (circuitJson's)
export function platedBox(p, part, at, mirror, size) {
  const r =
    p.outer != null
      ? { w: p.outer, h: p.outer }
      : turnOf(p.rect.turn ?? 0)
        ? holeSize(turnedPad(p, part, at, mirror))
        : size(p.rect.w, p.rect.h);
  return [p.x - r.w / 2, p.y - r.h / 2, p.x + r.w / 2, p.y + r.h / 2];
}

// A plated hole's copper: its width and height (a round pad, or a rounded rectangle; one turned on the board, the box
// square to the board round it)
export const holeSize = (e) => {
  if (e.outer_diameter != null) return { w: e.outer_diameter, h: e.outer_diameter };
  const w = e.rect_pad_width ?? e.outer_width,
    h = e.rect_pad_height ?? e.outer_height,
    t = ((e.rect_ccw_rotation ?? 0) * Math.PI) / 180;
  if (!t) return { w, h };
  const c = Math.abs(Math.cos(t)),
    s = Math.abs(Math.sin(t));
  return { w: w * c + h * s, h: w * s + h * c };
};

// Every pad of a pin: `${part}.${pin}` -> [pcb pad elements] (pads named alike each have a port)
export function padsByPin(out) {
  const comp = new Map(out.filter((e) => e.type === 'source_component').map((e) => [e.source_component_id, e.name]));
  const src = new Map(out.filter((e) => e.type === 'source_port').map((e) => [e.source_port_id, e]));
  const port = new Map(out.filter((e) => e.type === 'pcb_port').map((e) => [e.pcb_port_id, src.get(e.source_port_id)]));
  const map = new Map();
  for (const e of out.filter((x) => (x.type === 'pcb_smtpad' || x.type === 'pcb_plated_hole') && x.pcb_port_id)) {
    const sp = port.get(e.pcb_port_id);
    for (const key of new Set([sp.name, ...(sp.port_hints || [])])) {
      const k = `${comp.get(sp.source_component_id)}.${key}`;
      map.set(k, [...(map.get(k) || []), { e, sp }]);
    }
  }
  return map;
}

/**
 * Which net each piece of a board's copper is on, by id: a pad's by its port, a track's (and its vias') by the
 * connection it draws. Two pieces are on one net when the board's connections join them, or when they are pads of one
 * pin. (A pad's place does not say: an edge connector has two pads at one place, on the two sides of the board.)
 * @param {object[]} json
 * @returns {{ ofPort: (id: string) => string, ofTrace: (id: string) => string }} each net as a name of its own, the same
 *   for all that is on it
 */
export function padNets(json) {
  const nets = traceNets(json),
    source = new Map(json.filter((e) => e.type === 'pcb_port').map((e) => [e.pcb_port_id, e.source_port_id])),
    drawn = new Map(json.filter((e) => e.type === 'pcb_trace').map((e) => [e.pcb_trace_id, e.source_trace_id]));
  for (const e of json) if (e.type === 'source_port') nets.join(e.source_port_id, `${e.source_component_id}:${e.name}`);
  return { ofPort: (id) => nets.find(source.get(id)), ofTrace: (id) => nets.find(drawn.get(id)) };
}
