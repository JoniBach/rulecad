// Board outlines (shape: rounded, bevelled, circle, any polygon), and the shapes of pads and holes as the edge checks
// measure them against the outline.
import { leastDrill } from './board-basics.mjs';
import { insidePoints, segmentsGap, toSegment } from './geometry.mjs';
import { above0, count, from0, given, listOf, leftOut, num, optionsGiven, pair, point, refuse } from './given.mjs';

// Outlines for board.outline: closed polygons, counter-clockwise, centred on at (default the origin). Curves are cut
// into segments (default 8 per quarter circle: fine for a router and a fab, which mills them as arcs anyway).
const arc = (cx, cy, r, a0, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (Math.PI / 2) * (i / n);
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
// An outline's sizes, each { name: value }, and its options (at, and how many segments)
function outlineGiven(what, sizes, o) {
  for (const [k, v] of Object.entries(sizes)) given(what, k, v, ['r', 'b', 'r0'].includes(k) ? from0 : above0);
  optionsGiven(what, o, { at: leftOut(pair), segments: leftOut(count) });
}
/** @typedef {{ x: number, y: number }[]} Outline a closed list of points, in mm */
export const shape = {
  /** @param {number} w @param {number} h @param {{ at?: number[] }} [o] @returns {Outline} */
  rect: (w, h, o = {}) => {
    outlineGiven('shape.rect', { w, h }, o);
    const { at = [0, 0] } = o;
    return shape.polygon(
      [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
      ],
      { at },
    );
  },
  // corners rounded to radius r
  /** @param {number} w @param {number} h @param {number} r @param {{ at?: number[], segments?: number }} [o] @returns {Outline} */
  rounded: (w, h, r, o = {}) => {
    outlineGiven('shape.rounded', { w, h, r }, o);
    const { at = [0, 0], segments = 8 } = o;
    if (r > Math.min(w, h) / 2)
      refuse(
        'pcb.fit',
        `shape.rounded: a corner radius of ${r} mm is more than half the shorter side (${Math.min(w, h) / 2} mm of ${w} x ${h}), so the outline would cross itself: make it ${Math.min(w, h) / 2} or less`,
        { field: 'r', got: r },
      );
    if (r <= 0) return shape.rect(w, h, { at });
    const x = w / 2 - r,
      y = h / 2 - r;
    return [
      ...arc(x, -y, r, -Math.PI / 2, segments),
      ...arc(x, y, r, 0, segments),
      ...arc(-x, y, r, Math.PI / 2, segments),
      ...arc(-x, -y, r, Math.PI, segments),
    ].map((p) => ({ x: p.x + at[0], y: p.y + at[1] }));
  },
  // corners cut at 45 degrees, b along each side
  /** @param {number} w @param {number} h @param {number} b @param {{ at?: number[] }} [o] @returns {Outline} */
  bevelled: (w, h, b, o = {}) => {
    outlineGiven('shape.bevelled', { w, h, b }, o);
    const { at = [0, 0] } = o;
    return shape.polygon(
      [
        [-w / 2 + b, -h / 2],
        [w / 2 - b, -h / 2],
        [w / 2, -h / 2 + b],
        [w / 2, h / 2 - b],
        [w / 2 - b, h / 2],
        [-w / 2 + b, h / 2],
        [-w / 2, h / 2 - b],
        [-w / 2, -h / 2 + b],
      ],
      { at },
    );
  },
  // a ring from radius r0 to r1, open by gap at angle (radians) so it is one outline: for a contact ring's copper
  /** @param {number} r0 @param {number} r1 @param {{ gap?: number, angle?: number, segments?: number, at?: number[] }} [o] @returns {number[][]} */
  ring: (r0, r1, o = {}) => {
    outlineGiven('shape.ring', { r0, r1 }, o);
    optionsGiven('shape.ring', o, { gap: leftOut(num), angle: leftOut(num) });
    const { gap = 0.3, angle = 0, segments = 48, at = [0, 0] } = o;
    const a0 = angle + gap / r1 / 2,
      a1 = angle + Math.PI * 2 - gap / r1 / 2,
      b0 = angle + gap / r0 / 2,
      b1 = angle + Math.PI * 2 - gap / r0 / 2;
    const arcAt = (r, s, e) =>
      Array.from({ length: segments + 1 }, (_, i) => {
        const a = s + ((e - s) * i) / segments;
        return [at[0] + r * Math.cos(a), at[1] + r * Math.sin(a)];
      });
    return [...arcAt(r1, a0, a1), ...arcAt(r0, b1, b0)];
  },
  /** @param {number} d @param {{ at?: number[], segments?: number }} [o] @returns {Outline} */
  circle: (d, o = {}) => {
    outlineGiven('shape.circle', { d }, o);
    const { at = [0, 0], segments = 32 } = o;
    return Array.from({ length: segments }, (_, i) => ({
      x: at[0] + (d / 2) * Math.cos((Math.PI * 2 * i) / segments),
      y: at[1] + (d / 2) * Math.sin((Math.PI * 2 * i) / segments),
    }));
  },
  /** @param {number[][]} points @param {{ at?: number[] }} [o] @returns {Outline} */
  polygon: (points, o = {}) => {
    given('shape.polygon', 'points', points, listOf(pair, 'a list of points, [x, y]'));
    optionsGiven('shape.polygon', o, { at: leftOut(pair) });
    const { at = [0, 0] } = o;
    return points.map(([x, y]) => ({ x: x + at[0], y: y + at[1] }));
  },
};
/**
 * Whether the point (x, y) is inside the polygon, by the even-odd rule (@rulecad/fea/geom's pointInPolygon). A point on
 * an edge may read either way.
 * @param {{ x: number, y: number }[]} points @param {number} x @param {number} y @returns {boolean}
 */
export function inside(points, x, y) {
  given('inside', 'points', points, listOf(point, 'a list of points, { x, y }'));
  given('inside', 'x', x, num);
  given('inside', 'y', y, num);
  return insidePoints(points, { x, y });
}
/**
 * The same with nothing checked, for the board checks, which ask it of every corner of every pad.
 * @param {{ x: number, y: number }[]} points @param {number} x @param {number} y @returns {boolean}
 */
export const within = (points, x, y) => insidePoints(points, { x, y });
// How far the point is from the nearest side of the outline (a closed list of points), in mm
export function toEdge(points, x, y) {
  let d = Infinity;
  for (let i = 0; i < points.length; i++)
    d = Math.min(d, toSegment({ x, y }, points[i], points[(i + 1) % points.length]));
  return d;
}
// Do two line segments (a-b and c-d) cross, each passing through the other (not where they only touch)?
function segmentsCross(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
// A pad's or a hole's whole shape, as the edge test takes it: a core (one point, the two ends of a slot's middle line,
// or a rectangle's or polygon's corners), in the board's frame, and how far the shape reaches round it (r: a circle's
// or a slot's radius, a rounded rectangle's corner radius). deg turns it counter-clockwise about its centre (cx, cy)
function coreShape(cx, cy, corners, r, deg = 0) {
  const a = (Number(deg || 0) * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return { pts: corners.map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c })), r };
}
// a slot, a pill or an oval (taken as a slot: the oval's ellipse lies inside it): two circles at its ends and the band
const slotShape = (cx, cy, w, h, deg) => {
  const r = Math.min(w, h) / 2,
    l = Math.abs(w - h) / 2;
  return coreShape(cx, cy, w >= h ? [[-l, 0], [l, 0]] : [[0, -l], [0, l]], r, deg); // prettier-ignore
};
// a rectangle, its corners rounded to br (none: square corners)
const rectShape = (cx, cy, w, h, br, deg) => {
  const r = Math.max(0, Math.min(br ?? 0, w / 2, h / 2)),
    x = w / 2 - r,
    y = h / 2 - r;
  return coreShape(cx, cy, [[-x, -y], [x, -y], [x, y], [-x, y]], r, deg); // prettier-ignore
};
// A hole as the fab drills it (a plated hole's drill, off its pad's centre where it's set off): a circle, a slot or a
// rectangle. kind says which, w and h its size before any turn
export function holeShape(e) {
  const x = e.x + (e.hole_offset_x ?? 0),
    y = e.y + (e.hole_offset_y ?? 0),
    deg = e.hole_ccw_rotation ?? e.ccw_rotation ?? 0;
  if (e.hole_width != null && e.hole_height != null && e.hole_shape !== 'circle') {
    const [w, h] = [e.hole_width, e.hole_height];
    return e.hole_shape === 'rect'
      ? { ...rectShape(x, y, w, h, 0, deg), kind: 'rect', w, h }
      : { ...slotShape(x, y, w, h, deg), kind: 'slot', w, h };
  }
  const d = e.hole_diameter ?? e.hole_width ?? 0;
  return e.hole_shape === 'square'
    ? { ...rectShape(x, y, d, d, 0, 0), kind: 'rect', w: d, h: d }
    : { ...coreShape(x, y, [[0, 0]], d / 2), kind: 'circle', w: d, h: d };
}
// A pad's copper (a surface pad, or the copper round a plated hole; an unplated hole, its hole), its whole shape
export function copperShape(e) {
  if (e.type === 'pcb_hole') return holeShape(e);
  if (e.type === 'pcb_smtpad') {
    if (e.shape === 'circle') return coreShape(e.x, e.y, [[0, 0]], e.radius);
    if (e.shape === 'polygon') return { pts: e.points.map((q) => ({ x: q.x, y: q.y })), r: 0 };
    if (e.shape === 'pill' || e.shape === 'rotated_pill') return slotShape(e.x, e.y, e.width, e.height, e.ccw_rotation);
    return rectShape(e.x, e.y, e.width, e.height, e.corner_radius ?? e.rect_border_radius, e.ccw_rotation);
  }
  if (e.shape === 'circle') return coreShape(e.x, e.y, [[0, 0]], e.outer_diameter / 2);
  if (e.shape === 'oval' || e.shape === 'pill')
    return slotShape(e.x, e.y, e.outer_width, e.outer_height, e.ccw_rotation);
  if (e.shape === 'hole_with_polygon_pad')
    return coreShape(
      e.x,
      e.y,
      e.pad_outline.map((q) => [q.x, q.y]),
      0,
      e.ccw_rotation,
    );
  if (e.rect_pad_width != null)
    return rectShape(e.x, e.y, e.rect_pad_width, e.rect_pad_height, e.rect_border_radius, e.rect_ccw_rotation);
  return coreShape(e.x, e.y, [[0, 0]], 0); // (a shape this doesn't know: its centre, as before)
}
// Has a via or a plated hole a size for its copper (the pad round its hole)? Each shape by the fields copperShape reads
export const copperSized = (e) =>
  e.type === 'pcb_via' || e.shape === 'circle'
    ? e.outer_diameter > 0
    : e.shape === 'oval' || e.shape === 'pill'
      ? e.outer_width > 0 && e.outer_height > 0
      : e.shape === 'hole_with_polygon_pad'
        ? e.pad_outline?.length >= 3
        : e.rect_pad_width > 0 && e.rect_pad_height > 0;
// An outline's narrowest way across, in mm: for each of its sides, how far the outline reaches across that side's
// direction, and the least of those (a convex outline's least width; one with a notch or an L by its whole reach)
function leastAcross(points) {
  let least = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length],
      l = Math.hypot(b.x - a.x, b.y - a.y);
    if (!l) continue;
    const across = points.map((q) => ((q.x - a.x) * (b.y - a.y) - (q.y - a.y) * (b.x - a.x)) / l);
    least = Math.min(least, Math.max(...across) - Math.min(...across));
  }
  return least;
}
/**
 * The smallest width of the copper round a via's or a plated hole's hole, in mm, as a fab's least via pad is read
 * against it: a round pad's diameter, an oval's or a rectangle's smaller side, an outline's narrowest way across.
 * undefined where the copper has no size (copperSized).
 * @param {object} e a pcb_via or a pcb_plated_hole of the board's Circuit JSON @returns {number | undefined}
 */
export function leastCopper(e) {
  if (!copperSized(e)) return undefined;
  if (e.type === 'pcb_via' || e.shape === 'circle') return e.outer_diameter;
  if (e.shape === 'oval' || e.shape === 'pill') return Math.min(e.outer_width, e.outer_height);
  if (e.shape === 'hole_with_polygon_pad') return leastAcross(e.pad_outline);
  return Math.min(e.rect_pad_width, e.rect_pad_height);
}
// Is the outline convex (it turns one way at every corner)? An L, or a pad with a notch, is not. (A point given twice
// running, as where an outline ends on the point it began at, is one corner: taken as two, neither would show the turn)
function convex(outline) {
  const points = outline.filter((q, i) => {
    const next = outline[(i + 1) % outline.length];
    return Math.hypot(next.x - q.x, next.y - q.y) > 1e-9;
  });
  let turn = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length],
      c = points[(i + 2) % points.length],
      cross = Math.sign((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x));
    if (cross && turn && cross !== turn) return false;
    turn ||= cross;
  }
  return true;
}
// How far the sides of a hole's core (a slot's middle line, a rectangular hole's sides) lie inside an outline of
// copper, at their nearest to it, in mm: the least gap between a side of the core and a side of the outline. Where a
// side of the core crosses the outline (the copper is cut away under the hole between the core's corners), 0 or
// below: how far out of the copper the side goes, read at 64 places along it
const STEPS = 64;
function sidesDepth(core, outline, depth) {
  const sides = core.length < 3 ? [[core[0], core[1]]] : core.map((q, i) => [q, core[(i + 1) % core.length]]);
  let near = Infinity,
    crossed = false;
  for (const [a, b] of sides)
    for (let j = 0; j < outline.length; j++) {
      const c = outline[j],
        d = outline[(j + 1) % outline.length];
      crossed ||= segmentsCross(a, b, c, d);
      near = Math.min(near, segmentsGap(a, b, c, d));
    }
  if (!crossed) return near;
  const along = sides.flatMap(([a, b]) =>
    Array.from({ length: STEPS + 1 }, (_, i) => ({
      x: a.x + ((b.x - a.x) * i) / STEPS,
      y: a.y + ((b.y - a.y) * i) / STEPS,
    })),
  );
  return Math.min(0, ...along.map(depth));
}
// The narrowest copper ring round a via's or a plated hole's hole, in mm (below 0, the hole breaks out of its pad), or
// null where the hole or its copper has no size. A round hole in a round pad: the pad's diameter less the hole's,
// halved. Any other (a slot, a hole in a rectangular or oval pad, a hole off its pad's centre): for each point of the
// hole's core (its centre, a slot's two ends, a square hole's corners), how far it lies inside the copper, less the
// hole's radius; where the copper is convex, the narrowest ring is at one of those points (a slot is measured on its
// narrow side, an off-centre hole on its thin side). A pad drawn as an outline need not be convex (an L, a notch):
// its copper can come nearer the hole between the core's points than at any of them, so there each side of the
// core is measured against each side of the outline too (sidesDepth; issue #807)
export function ringOf(e) {
  if (!(leastDrill(e) > 0) || !copperSized(e)) return null;
  if (e.type === 'pcb_via' || (e.shape === 'circle' && e.hole_diameter != null && !e.hole_offset_x && !e.hole_offset_y))
    return (e.outer_diameter - e.hole_diameter) / 2;
  return ringIn(holeShape(e), copperShape(e));
}
// The narrowest ring a piece of copper leaves round a hole (holeShape's and copperShape's), as ringOf measures it
function ringIn(bore, copper) {
  const n = copper.pts.length;
  // how far a point lies inside the copper: its rounding less the point's distance from the copper's core (a point,
  // a slot's middle line or a polygon; inside a polygon, the distance to its nearest side counts the other way)
  const depth = (q) => copper.r - (n >= 3 && within(copper.pts, q.x, q.y) ? -1 : 1) * toEdge(copper.pts, q.x, q.y);
  const atPoints = Math.min(...bore.pts.map(depth)),
    dented = n >= 3 && bore.pts.length >= 2 && !convex(copper.pts);
  const between = dented ? sidesDepth(bore.pts, copper.pts, depth) : Infinity;
  return Math.min(atPoints, between) - bore.r;
}
/** The least ring round a plated hole, in mm, where the fab's own figure (annular_min) is not given: JLCPCB's. */
export const LEAST_RING = 0.18;
/**
 * The ring round each via's and plated hole's hole, in mm (ringOf), counting the bare lands laid over its pad: copper of
 * the hole's own pin, one pad with it, as KiCad draws round a mounting hole. Each side of the board by its widest piece
 * of copper, and the ring is the side's that has less: a land on one side alone does not help the other. own: its own
 * pad's ring, the lands left out. via: whether it is held to a via's figures, as a plated hole in a surface pad of its
 * own pin is (a chip's thermal vias under its exposed pad; a bare land makes it no via).
 * @param {object[]} json @returns {{ e: object, ring: number, own: number, via: boolean }[]} those with a size for both
 *   the hole and its copper
 */
export function ringsOf(json) {
  const surface = json.filter((e) => e.type === 'pcb_smtpad'),
    bare = (e) => e.rulecad_paste === false;
  const padPins = new Set(surface.filter((e) => !bare(e)).map((e) => `${e.pcb_component_id}:${e.port_hints?.[0]}`));
  const inPad = (e) =>
    e.port_hints?.slice(1).some((h) => padPins.has(`${e.pcb_component_id}:${String(h).replace(/^pin/, '')}`));
  const landsOn = (e, side) =>
    surface.filter((q) => bare(q) && q.layer === side && q.pcb_port_id && q.pcb_port_id === e.pcb_port_id);
  const withLands = (e, own) => {
    const on = (side) => Math.max(own, ...landsOn(e, side).map((q) => ringIn(holeShape(e), copperShape(q))));
    return Math.min(on('top'), on('bottom'));
  };
  return json
    .filter((e) => e.type === 'pcb_via' || e.type === 'pcb_plated_hole')
    .map((e) => ({ e, own: ringOf(e), via: e.type === 'pcb_via' || !!inPad(e) }))
    .filter((h) => h.own != null)
    .map((h) => ({ ...h, ring: h.e.type === 'pcb_via' ? h.own : withLands(h.e, h.own) }));
}
// Whether two shapes (copperShape's, holeShape's) overlap: the cores' nearest sides against what reaches round them
function overlap(a, b) {
  const sides = ({ pts }) =>
    pts.length < 3 ? [[pts[0], pts.at(-1)]] : pts.map((q, i) => [q, pts[(i + 1) % pts.length]]);
  const holds = (s, q) => s.pts.length > 2 && within(s.pts, q.x, q.y);
  if (holds(a, b.pts[0]) || holds(b, a.pts[0])) return true;
  return sides(a).some(([p, q]) =>
    sides(b).some(([c, d]) => segmentsCross(p, q, c, d) || segmentsGap(p, q, c, d) < a.r + b.r),
  );
}
/**
 * tscircuit's design checks of a board (runAllChecks), an unplated slot among them. They measure a track's room from a
 * slot by its shape, but take a slot for a point where they look for copper laid over a hole: it is given them with a
 * size there, and what its box alone touches, and not the slot, is left out.
 * @param {object[]} json @returns {Promise<object[]>} what they found
 */
export async function designRules(json) {
  const { runAllChecks } = await import('@tscircuit/checks');
  const slots = new Map(
    json.filter((e) => e.hole_shape === 'rotated_pill' && e.pcb_hole_id).map((e) => [e.pcb_hole_id, e]),
  );
  if (!slots.size) return runAllChecks(json);
  const found = await runAllChecks(
    json.map((e) => (slots.has(e.pcb_hole_id) ? { ...e, width: e.hole_width, height: e.hole_height } : e)),
  );
  const kinds = ['pcb_hole', 'pcb_smtpad', 'pcb_plated_hole'];
  const real = (e) => {
    if (e.related_errors?.length) return e.related_errors.some(real); // (all that is wrong between two parts, as one)
    if (e.type !== 'pcb_footprint_overlap_error' || !e.pcb_hole_ids?.some((id) => slots.has(id))) return true;
    const two = kinds.flatMap((k) => (e[`${k}_ids`] ?? []).map((id) => json.find((q) => q[`${k}_id`] === id)));
    return two.length !== 2 || two.includes(undefined) || overlap(...two.map(copperShape));
  };
  return found.filter(real);
}
// How far a shape (coreShape's) reaches past the edge of an outline (a closed list of points), in mm: above 0, it
// crosses the edge by that much; 0 or below, it is inside, that far clear of the edge
export function reachPast(outline, s) {
  const from = s.pts.map((q) => (within(outline, q.x, q.y) ? 1 : -1) * toEdge(outline, q.x, q.y)); // inward
  if (from.some((f) => f < 0)) return s.r - Math.min(...from); // a corner outside: the farthest out, and its rounding
  let near = Infinity, // every corner inside: how near the outline's sides come to the core's (0 where they cross)
    crossed = false;
  const n = s.pts.length,
    sides = n < 3 ? [[0, n - 1]] : s.pts.map((_, i) => [i, (i + 1) % n]);
  for (const [i, k] of sides)
    for (let j = 0; j < outline.length; j++) {
      const c = outline[j],
        d = outline[(j + 1) % outline.length];
      crossed ||= segmentsCross(s.pts[i], s.pts[k], c, d);
      near = Math.min(near, segmentsGap(s.pts[i], s.pts[k], c, d));
    }
  // The outline cuts into the core (a notch in the board poking into a pad between its corners): the shape crosses the
  // edge even with square corners (r 0), by as deep as the outline's corners reach into it
  const deep =
    n < 3 ? 0 : Math.max(0, ...outline.filter((q) => within(s.pts, q.x, q.y)).map((q) => toEdge(s.pts, q.x, q.y)));
  if (crossed || deep > 1e-9) return s.r + Math.max(deep, 1e-3);
  return s.r - near;
}
