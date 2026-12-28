// What circuit.mjs's modules share about a board as given: its parts' pads turned and mirrored, the sizes of holes and
// pads, the fab's least sizes, and checkBoard, which refuses a board described wrongly before anything is built.
import { rowCrossings } from '@rulecad/fea/geom';
import { turnOf } from './geometry.mjs';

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

// Solder paste: each side of an SMD pad's opening this share of the pad's (an aperture about 10% smaller than its pad, as
// stencil guides give for ordinary pads: 81% of the area; 0.7, tscircuit's, left 49%)
export const PASTE = 0.9;
// Quarter turns, counter-clockwise, as exact cosines and sines (no rounding error in pad positions)
const QUARTER = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] };
export function quarter(r = 0) {
  const t = QUARTER[((r % 360) + 360) % 360];
  if (!t) throw new Error(`a part's rotation is ${r}°: boards take 0, 90, 180 or 270`);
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

// A number as a message shows it: NaN and Infinity as themselves (JSON writes them null), nothing as nothing
const shownNumber = (n) =>
  n === undefined ? 'nothing' : typeof n === 'number' ? String(n) : (JSON.stringify(n) ?? String(n));
const isPlace = (n) => typeof n === 'number' && Number.isFinite(n);

// A board refused before anything is built, in plain words, where it has no size or a place that isn't a number (a
// mistake that would otherwise surface far away, as "reading toFixed" or "Illegal Parameters")
export function checkBoard(board) {
  if (board == null || typeof board !== 'object' || Array.isArray(board))
    throw new Error(
      `the board is an object ({ center, width, height, thickness, parts, ... }), not ${shownNumber(board)}`,
    );
  const place = (what, at) => {
    for (const [k, n] of Object.entries(at))
      if (!isPlace(n)) throw new Error(`${what}: ${k} is ${shownNumber(n)}, and it must be a number, in mm`);
  };
  // a plated pad's copper: a round pad's outer, or a rectangle or oval (rect: { w, h }), or both; with neither, or one
  // not a size, the part's place on the board would be NaN (issue #805)
  const size = (n) => isPlace(n) && n > 0;
  const copperSize = (what, p) => {
    if (p.rect == null && p.outer == null)
      throw new Error(
        `${what}: a plated pad needs the size of its copper: outer (a round pad's diameter, in mm) or rect: { w, h } (a rectangular or oval pad)`,
      );
    if (p.castellated && p.outer == null)
      throw new Error(
        `${what}: a castellated pad (a half hole on the board's edge) needs outer, its round copper's diameter in mm, which says where tracks join it`,
      );
    if (p.outer != null && !size(p.outer))
      throw new Error(`${what}: its outer is ${shownNumber(p.outer)}, and it must be a number above 0, in mm`);
    if (p.rect != null)
      for (const k of ['w', 'h'])
        if (!size(p.rect?.[k]))
          throw new Error(
            `${what}: its rect's ${k} is ${shownNumber(p.rect?.[k])}, and it must be a number above 0, in mm (rect: { w, h } is the pad's copper)`,
          );
  };
  if (board.outline) {
    if (!Array.isArray(board.outline)) throw new Error('the board outline is a list of points ({ x, y }, in mm)');
    board.outline.forEach((q, i) => place(`the board outline's point ${i + 1}`, { x: q?.x, y: q?.y }));
  } else {
    for (const k of ['width', 'height'])
      if (!(isPlace(board[k]) && board[k] > 0))
        throw new Error(
          `the board needs a size: its ${k} is ${shownNumber(board[k])}, and it must be a number above 0, in mm (or give an outline, a list of points)`,
        );
    if (board.center == null || typeof board.center !== 'object')
      throw new Error(`the board needs its centre: center is ${shownNumber(board.center)}, and it is { x, y }, in mm`);
    place("the board's centre", { x: board.center.x, y: board.center.y });
  }
  for (const part of board.parts || []) {
    const who = `part ${part?.name ?? '(no name)'}`;
    place(who, { x: part?.x, y: part?.y });
    (part.pads || []).forEach((p, i) => {
      place(`${who}, pad ${p?.pin ?? i + 1}`, { x: p?.x, y: p?.y });
      if (p && !p.smd && !p.points) copperSize(`${who}, pad ${p?.pin ?? i + 1}`, p);
    });
    (part.holes || []).forEach((h, i) => place(`${who}, hole ${i + 1}`, { x: h?.x, y: h?.y, d: h?.d }));
  }
  (board.holes || []).forEach((h, i) => place(`the board's hole ${i + 1}`, { x: h?.x, y: h?.y, d: h?.d }));
  (board.traces || []).forEach((t, i) =>
    (t?.path || []).forEach((q, j) => place(`trace ${i + 1}, its point ${j + 1}`, { x: q?.x, y: q?.y })),
  );
  // silkscreen goes on the top or the bottom (unset: the top); any other layer is plotted by no Gerber, so the label
  // would pass the checks and be missing from the board the fab makes (issue #858)
  (board.silk || []).forEach((s, i) => {
    if (s?.layer != null && s.layer !== 'top' && s.layer !== 'bottom')
      throw new Error(
        `the board's silkscreen ${i + 1} (${s.rect ? 'a bar' : JSON.stringify(String(s.text))}): its layer is ${JSON.stringify(s.layer)}, and it must be 'top' or 'bottom' (or left out, for the top)`,
      );
  });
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
