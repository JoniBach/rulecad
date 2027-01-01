// Routed tracks, tidied: where an autorouter's track wiggles, doubles back or detours, the bends between two of its points
// are dropped and the two joined straight, wherever that straight run keeps its clearance from all other copper, holes
// and the board's edge. A bend sharper than a right angle is cut across. A track's ends and vias stay exactly where they
// were, so it still starts and finishes on the same pads, and changes layer in the same places. Tracks not passed in are
// never moved; they are only kept clear of.
//
// smoothCircuit(json, { movable, clearance }) works on Circuit JSON (tscircuit's board format) as a whole; smooth()
// is the geometry underneath, for any board description.
//
// This is the package's core, the code finish.mjs builds on: finish.mjs imports it, and smooth.mjs gathers both, so no
// module imports one that imports it back (a loop that a loader without cycle support, such as the JSCAD web app's,
// goes round until the stack runs out: issue #278).
import { pointInPolygon, pointSegmentDistance, segmentDistance } from '@rulecad/fea/geom';

/**
 * Tracks pulled tight, round everything in their way.
 * tracks: [{ route: [{ route_type: 'wire', x, y, width, layer } | { route_type: 'via', x, y, ... }], net, leads }]: the
 *   tracks that may change, each route as Circuit JSON has it. net: anything comparable; copper of the same net isn't in
 *   the way. leads: { start, end }, copper a track carries on from at that end (such as a kept stub), as points from its
 *   root to the track's end: cut back where the track turns back on it (see trimLead); each track's trimmed
 *   { start, end } then says what's left of them
 * obstacles: [{ layer, net, shape }] where layer is 'top', 'bottom', ... or '*' (every layer), and shape is
 *   { circle: { x, y, r } }, { capsule: { a, b, r } } (a track or a pill), or { polygon: [{ x, y }, ...] }; each with
 *   clear (mm, its own clearance, overriding the default)
 * outline: the board's edge, a polygon [{ x, y }, ...], with edge (mm): how far copper keeps from it
 * clearance: copper to copper (mm)
 * A point with x and y but no route_type is a wire point too, so plain { x, y, width, layer } points work. Every wire
 * point needs a width above 0 and a layer; anything smooth can't read (a point given as [x, y], a clearance that isn't a
 * number of mm, 0 or more) is refused with an error naming it, rather than smoothed through what it can't see.
 * Returns the routes, in order: each a copy of its track's route with bend points removed, and sharp bends (under 90°)
 * cut across where there's room. The points kept are the ones given (the same objects); a cut across a bend adds new
 * points, copies of the bend's point moved.
 * @param {{ route: object[], net?: any }[]} tracks @param {object[]} obstacles
 * @param {{ clearance?: number, outline?: { x: number, y: number }[] | null, edge?: number }} [o]
 * @returns {object[][]}
 */
export function smooth(tracks, obstacles, { clearance = 0.1, outline = null, edge = 0.2 } = {}) {
  checkInput(tracks, obstacles, { clearance, outline, edge });
  // how far past a run to look for what is near it: the farthest any obstacle's clearance reaches (issue #412)
  const farthest = obstacles.reduce((m, o) => Math.max(m, o.clear ?? 0), Math.max(clearance, edge));
  const grid = new Grid(1);
  const add = (o) => {
    o.box = boxOf(o.shape);
    grid.insert(o);
    return o;
  };
  for (const o of obstacles) add({ ...o });
  // Each track's own segments, in the way of every other track, and updated as it is smoothed
  const own = tracks.map((t) =>
    segmentsOf(t.route).map((s) =>
      add({ layer: s.layer, net: t.net, track: t, shape: { capsule: { a: s.a, b: s.b, r: s.w / 2 } } }),
    ),
  );
  return tracks.map((t, k) => {
    const ok = (a, b, layer, w, was) => clear(a, b, layer, w, t, was);
    // Pulled tight, then any sharp bend left (under 90°: a hook, or a spike out and back) cut across, again until
    // nothing changes: jumping to the farthest point it can reach, a pass can land on a hook's tip, which the next undoes
    let route = t.route;
    // A lead-in it may cut back first (a kept stub its start or end joins), while the track turns back on it
    t.trimmed = {};
    for (const side of ['start', 'end']) {
      const lead = t.leads?.[side];
      if (!lead || lead.length < 3) continue;
      const cut = trimLead(
        lead.map((p) => ({ ...p })),
        side === 'start' ? route : [...route].reverse(),
        ok,
      );
      if (!cut) continue;
      route = side === 'start' ? cut.route : cut.route.reverse();
      t.trimmed[side] = cut.lead;
    }
    for (let pass = 0; pass < 6; pass++) {
      const was = route;
      route = cutSharp(pull(route, ok), ok);
      if (route.length === was.length && route.every((p, i) => p === was[i])) break;
    }
    for (const o of own[k]) grid.remove(o); // its new segments take the old ones' place
    own[k] = segmentsOf(route).map((s) =>
      add({ layer: s.layer, net: t.net, track: t, shape: { capsule: { a: s.a, b: s.b, r: s.w / 2 } } }),
    );
    return route;
  });

  // A straight run from a to b, w wide, on layer, clear of everything not the track's own and not of its net. was: the
  // segments it replaces: it may also come as close to something as they already did, never closer, so a track the
  // router packed in tighter than clearance can still be straightened, and is never left worse
  function clear(a, b, layer, w, track, was = null) {
    const r = w / 2,
      reach = r + farthest + 1;
    const near = grid.query({
      x0: Math.min(a.x, b.x) - reach,
      y0: Math.min(a.y, b.y) - reach,
      x1: Math.max(a.x, b.x) + reach,
      y1: Math.max(a.y, b.y) + reach,
    });
    const before = (shape) => Math.min(...was.map(([p, q]) => distance(p, q, shape)));
    for (const o of near) {
      if (o.track === track || (o.layer !== '*' && o.layer !== layer)) continue;
      if (track.net != null && o.net != null && o.net === track.net) continue;
      const d = distance(a, b, o.shape);
      if (d < r + (o.clear ?? clearance) - 1e-9 && !(was && d >= before(o.shape) - 1e-9)) return false;
    }
    if (outline) {
      if (!inside(outline, a) || !inside(outline, b)) return false;
      for (let i = 0; i < outline.length; i++) {
        const e = [outline[i], outline[(i + 1) % outline.length]],
          d = segSeg(a, b, ...e);
        if (d < r + edge - 1e-9 && !(was && d >= Math.min(...was.map(([p, q]) => segSeg(p, q, ...e))) - 1e-9))
          return false;
      }
    }
    return true;
  }
}

// A wire point: one marked so, or one with no route_type at all (plain { x, y, width, layer })
const isWire = (p) => p.route_type === 'wire' || p.route_type == null;

const FORMAT =
  'give each point as { x, y, width, layer } (mm; route_type "wire" may be added, and a via is ' +
  '{ route_type: "via", x, y })';
const mm = (v) => typeof v === 'number' && Number.isFinite(v);
// a value as a message shows it: short, and never itself an error (a BigInt or a loop of objects can't be JSON)
const said = (v) => {
  let s;
  try {
    s = typeof v === 'number' || typeof v === 'bigint' ? String(v) : (JSON.stringify(v) ?? String(v));
  } catch {
    s = typeof v === 'object' ? 'an object it cannot show' : typeof v;
  }
  return s.length > 60 ? `${s.slice(0, 57)}...` : s;
};

// smooth()'s input checked, so that nothing it can't read is smoothed through as if it weren't there (issue #412): a
// width or clearance that isn't a number compares false with every distance, and an unknown point format is never moved
function checkInput(tracks, obstacles, { clearance, outline, edge }) {
  const fail = (what) => {
    throw new Error(`smooth: ${what}`);
  };
  if (!Array.isArray(tracks))
    fail(`tracks must be a list of tracks, each { route: [points], net }, not ${said(tracks)}.`);
  if (!Array.isArray(obstacles))
    fail(
      `obstacles must be a list of { layer, net, shape }, not ${said(obstacles)}. Pass [] when nothing is in the way.`,
    );
  for (const [name, v] of [
    ['clearance', clearance],
    ['edge', edge],
  ])
    if (!mm(v) || v < 0) fail(`${name} must be a number of mm, 0 or more, not ${said(v)}.`);
  tracks.forEach((t, i) => {
    const which = `track ${i + 1}`;
    if (!t || typeof t !== 'object' || !Array.isArray(t.route))
      fail(`${which} has no route: give each track as { route: [points], net }; ${FORMAT}.`);
    t.route.forEach((p, k) => {
      const at = `${which}, point ${k + 1}`;
      if (!p || typeof p !== 'object' || Array.isArray(p)) fail(`${at} is ${said(p)}: ${FORMAT}.`);
      if (!mm(p.x) || !mm(p.y)) fail(`${at} needs x and y, numbers in mm: ${FORMAT}.`);
      if (!isWire(p)) return;
      if (p.width === undefined) fail(`${at} has no width: give every point of a track its width in mm, above 0.`);
      if (!mm(p.width) || p.width <= 0) fail(`${at} has width ${said(p.width)}: it must be a number of mm above 0.`);
      if (p.layer == null) fail(`${at} has no layer: give every point of a track its layer, such as 'top'.`);
    });
  });
  obstacles.forEach((o, i) => {
    const which = `obstacle ${i + 1}`,
      s = o?.shape;
    if (!o || typeof o !== 'object') fail(`${which} is ${said(o)}: give each obstacle as { layer, net, shape }.`);
    if (o.layer == null)
      fail(`${which} has no layer: give it the layer it is on, such as 'top', or '*' for every layer.`);
    if (!s || !(s.circle || s.capsule || Array.isArray(s.polygon)))
      fail(
        `${which} has no shape smooth can read: give { circle: { x, y, r } }, { capsule: { a, b, r } } or ` +
          '{ polygon: [{ x, y }, ...] }.',
      );
    if (o.clear != null && (!mm(o.clear) || o.clear < 0))
      fail(`${which} has clear ${said(o.clear)}: its own clearance must be a number of mm, 0 or more.`);
  });
  if (outline != null && (!Array.isArray(outline) || outline.length < 3 || !outline.every((p) => mm(p?.x) && mm(p?.y))))
    fail("outline must be the board's edge, a list of at least three points { x, y } in mm, or null for none.");
}

// One track pulled tight: along each run of points on one layer and at one width, from each kept point straight to the
// farthest point after it that it can reach clear (or no closer to anything than the stretch it replaces already came);
// the points skipped are dropped. Vias and layer changes end a run.
function pull(r, isClear) {
  const out = [];
  for (let i = 0; i < r.length;) {
    out.push(r[i]);
    let end = i; // the last point of the run from here
    if (isWire(r[i]))
      while (
        end + 1 < r.length &&
        isWire(r[end + 1]) &&
        r[end + 1].layer === r[i].layer &&
        r[end + 1].width === r[i].width
      )
        end++;
    let next = i + 1;
    for (let k = end; k > i + 1; k--)
      if (
        isClear(
          r[i],
          r[k],
          r[i].layer,
          r[i].width,
          r.slice(i, k).map((p, m) => [p, r[i + m + 1]]),
        )
      ) {
        next = k;
        break;
      }
    i = next;
  }
  return out;
}

// A bend sharper than a right angle, with a point before and after it on its run, cut across: the cut joins a point on
// each leg, the same distance back from the bend, as far back as the cut keeps its clearance (all the way back to the
// nearer of the two points, which removes a spike out and back). Each of the two new bends is then wider than 90°
function cutSharp(r, isClear) {
  const out = [...r],
    same = (p, q) => isWire(p) && isWire(q) && p.layer === q.layer && p.width === q.width;
  for (let i = 1; i + 1 < out.length; i++) {
    const a = out[i - 1],
      b = out[i],
      c = out[i + 1];
    if (!same(a, b) || !same(b, c)) continue;
    const la = Math.hypot(a.x - b.x, a.y - b.y),
      lc = Math.hypot(c.x - b.x, c.y - b.y);
    if (la < 1e-6 || lc < 1e-6 || ((a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)) / (la * lc) <= 1e-9) continue; // 90° or wider
    const at = (d) => [
      { ...b, x: b.x + ((a.x - b.x) * d) / la, y: b.y + ((a.y - b.y) * d) / la },
      { ...b, x: b.x + ((c.x - b.x) * d) / lc, y: b.y + ((c.y - b.y) * d) / lc },
    ];
    const fits = (d) => {
      const [p, q] = at(d);
      return isClear(p, q, b.layer, b.width, [
        [p, b],
        [b, q],
      ]);
    }; // no closer to anything than the corner it cuts
    const most = Math.min(la, lc);
    let d = fits(most) ? most : 0;
    if (!d) {
      let lo = 0,
        hi = most;
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      d = lo;
    }
    if (d < 0.01) continue; // no room to cut: the bend stays
    const [p, q] = at(d),
      ends = [Math.abs(d - la) < 1e-9 ? null : p, Math.abs(d - lc) < 1e-9 ? null : q].filter(Boolean); // a cut reaching a point joins it there
    const pts = ends.map((e) => {
      const { start_pcb_port_id, end_pcb_port_id, ...rest } = e;
      return rest;
    }); // (a new point is no pad's)
    out.splice(i, 1, ...pts);
    if (Math.abs(d - la) < 1e-9 && Math.abs(d - lc) < 1e-9) i--; // the bend's two points now meet: look at the corner they make
  }
  return out;
}

// A lead-in cut back: lead runs from its root to the track's first point (copper the track carries on from, such as a
// kept stub). While the track leaves that point turning back on the lead (sharper than a right angle), the joint moves
// back along the lead, a point at a time, or part of the way along its last segment, as far as the new first segment
// keeps its clearance (or comes no closer to anything than before). The lead's first segment always stays.
// -> { route, lead } (the lead as now, root first), or null if nothing moved
function trimLead(lead, r, isClear) {
  r = [...r];
  let moved = false;
  while (lead.length > 2) {
    const J = r[0],
      A = lead[lead.length - 2],
      N = r[1];
    if (!N || !isWire(J) || !isWire(N) || N.layer !== J.layer || (A.layer && A.layer !== J.layer)) break;
    if ((A.x - J.x) * (N.x - J.x) + (A.y - J.y) * (N.y - J.y) <= 1e-9) break; // 90° or wider: it doesn't turn back
    const at = (t) => ({ x: A.x + (J.x - A.x) * t, y: A.y + (J.y - A.y) * t }); // 0: at A, 1: at the joint
    const fits = (q) =>
      isClear({ ...J, ...q }, N, J.layer, J.width, [
        [{ ...J, ...q }, J],
        [J, N],
      ]);
    let q = null,
      whole = false;
    if (fits(A)) {
      q = A;
      whole = true;
    } else {
      let lo = 0,
        hi = 1;
      for (let k = 0; k < 14; k++) {
        const mid = (lo + hi) / 2;
        if (fits(at(mid))) hi = mid;
        else lo = mid;
      }
      if ((1 - hi) * Math.hypot(J.x - A.x, J.y - A.y) > 0.01) q = at(hi);
    }
    if (!q) break;
    const { start_pcb_port_id, end_pcb_port_id, ...joint } = { ...J, x: q.x, y: q.y }; // (a stub's end is no pad's)
    r[0] = joint;
    moved = true;
    if (whole) lead.pop();
    else {
      lead[lead.length - 1] = { ...lead[lead.length - 1], x: q.x, y: q.y };
      break;
    }
  }
  return moved ? { route: r, lead } : null;
}

// The wire segments of a route: { a, b, w, layer }
function segmentsOf(route) {
  const out = [];
  for (let i = 0; i + 1 < route.length; i++) {
    const p = route[i],
      q = route[i + 1];
    if (isWire(p) && isWire(q) && p.layer === q.layer)
      out.push({ a: p, b: q, w: Math.max(p.width, q.width), layer: p.layer });
  }
  return out;
}

// ---- geometry ----
// The kit's shared geometry (@rulecad/fea/geom) takes points as [x, y]; a board's are { x, y }, as Circuit JSON has them
const xy = (p) => [p.x, p.y];
const pointSeg = (p, a, b) => pointSegmentDistance(xy(p), xy(a), xy(b));
/**
 * The distance between the segments a-b and c-d (0 if they cross).
 * @param {{ x: number, y: number }} a @param {{ x: number, y: number }} b @param {{ x: number, y: number }} c
 * @param {{ x: number, y: number }} d @returns {number}
 */
export const segSeg = (a, b, c, d) => segmentDistance(xy(a), xy(b), xy(c), xy(d));
/**
 * Whether a point is inside a polygon (even-odd).
 * @param {{ x: number, y: number }[]} poly @param {{ x: number, y: number }} p @returns {boolean}
 */
export const inside = (poly, p) => pointInPolygon(xy(p), poly.map(xy));
/**
 * The distance from the segment a-b to a shape's edge (0 if it reaches inside)
 */
export function distance(a, b, shape) {
  if (shape.circle) return Math.max(0, pointSeg(shape.circle, a, b) - shape.circle.r);
  if (shape.capsule) return Math.max(0, segSeg(a, b, shape.capsule.a, shape.capsule.b) - shape.capsule.r);
  const poly = shape.polygon;
  if (inside(poly, a) || inside(poly, b)) return 0;
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, segSeg(a, b, poly[i], poly[(i + 1) % poly.length]));
  return d;
}
function boxOf(shape) {
  if (shape.circle) {
    const { x, y, r } = shape.circle;
    return { x0: x - r, y0: y - r, x1: x + r, y1: y + r };
  }
  if (shape.capsule) {
    const { a, b, r } = shape.capsule;
    return {
      x0: Math.min(a.x, b.x) - r,
      y0: Math.min(a.y, b.y) - r,
      x1: Math.max(a.x, b.x) + r,
      y1: Math.max(a.y, b.y) + r,
    };
  }
  const xs = shape.polygon.map((p) => p.x),
    ys = shape.polygon.map((p) => p.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
// Shapes filed by the square cells their bounds cover, to find those near a segment quickly
class Grid {
  constructor(size) {
    this.size = size;
    this.cells = new Map();
  }
  *keys(b) {
    const s = this.size;
    for (let i = Math.floor(b.x0 / s); i <= Math.floor(b.x1 / s); i++)
      for (let j = Math.floor(b.y0 / s); j <= Math.floor(b.y1 / s); j++) yield `${i},${j}`;
  }
  insert(o) {
    for (const k of this.keys(o.box)) {
      if (!this.cells.has(k)) this.cells.set(k, new Set());
      this.cells.get(k).add(o);
    }
  }
  remove(o) {
    for (const k of this.keys(o.box)) this.cells.get(k)?.delete(o);
  }
  query(b) {
    const out = new Set();
    for (const k of this.keys(b)) for (const o of this.cells.get(k) || []) out.add(o);
    return out;
  }
}

// ---- Circuit JSON ----
/**
 * A board's tracks pulled tight, as smooth() does, read from and written back to Circuit JSON. Only the pcb_trace elements
 * movable(trace) picks change; every pad, hole, via, other track and the board's edge (pcb_board's outline, or its
 * rectangle) is kept clear of. Copper of the same net (joined by its source traces) isn't in the way.
 * clearance: copper to copper (default: the board's min_trace_to_pad_edge_clearance, else 0.1);
 * holes, a via's among them, keep min_trace_to_hole_edge_clearance (0.2) from their edge, and rulecad_keepout (a screw head's room) from
 * their centre; the board's edge keeps min_board_edge_clearance (0.2).
 * leads(trace): the copper a track carries on from at each end ({ start, end }: points from its root to the track's end),
 * which may be cut back where the track turns back on it; trimmed maps a track's pcb_trace_id to what's left of its
 * leads ({ start, end }, the same way round). The caller shortens that copper to match.
 * Returns { json: a copy with the tracks replaced, routes: a Map from each changed track's pcb_trace_id to its new route,
 * trimmed, changed: how many tracks changed, dropped: bend points dropped }.
 * @param {object[]} json @param {{ movable?: (trace: object) => boolean, clearance?: number, leads?: (trace: object) => any }} [o]
 */
export function smoothCircuit(json, { movable = () => true, clearance, leads = () => null } = {}) {
  if (!Array.isArray(json))
    throw new Error(
      'smoothCircuit: give the board as Circuit JSON, a list of elements such as pcb_trace and pcb_smtpad.',
    );
  const net = netsOf(json);
  const board = json.find((e) => e.type === 'pcb_board') || {};
  const gap = clearance ?? board.min_trace_to_pad_edge_clearance ?? 0.1,
    holeGap = board.min_trace_to_hole_edge_clearance ?? 0.2;
  const outline = board.outline?.length
    ? board.outline
    : board.center
      ? [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([sx, sy]) => ({
          x: board.center.x + (sx * board.width) / 2,
          y: board.center.y + (sy * board.height) / 2,
        }))
      : null;
  const moving = json.filter((e) => e.type === 'pcb_trace' && movable(e));
  const still = new Set(moving);
  const obstacles = copperOf(json, net, still, holeGap);
  const tracks = moving.map((e) => ({ route: e.route, net: net(e), leads: leads(e) }));
  const routes = smooth(tracks, obstacles, { clearance: gap, outline, edge: board.min_board_edge_clearance ?? 0.2 });
  const by = new Map(moving.map((e, k) => [e, routes[k]]));
  const changes = new Map(),
    out = json.map((e) => {
      const r = by.get(e);
      if (!r || (r.length === e.route.length && r.every((p, i) => p === e.route[i]))) return e;
      changes.set(e.pcb_trace_id, r);
      return { ...e, route: r };
    });
  const trimmed = new Map(
    moving.map((e, k) => [e.pcb_trace_id, tracks[k].trimmed]).filter(([, t]) => t && (t.start || t.end)),
  );
  return {
    json: out,
    routes: changes,
    trimmed,
    changed: changes.size,
    dropped: [...by].reduce((n, [e, r]) => n + e.route.length - r.length, 0),
  };
}

/**
 * Everything on a board a track keeps clear of, as smooth()'s obstacles: pads, plated holes and their copper, vias
 * and their holes, unplated holes (and a screw head's room round one), and every track not in skip (each segment a
 * capsule). net: netsOf(json); holeGap: the clearance a hole's edge keeps
 */
export function copperOf(json, net, skip = new Set(), holeGap = 0.2) {
  const obstacles = [];
  for (const e of json) {
    if (e.type === 'pcb_smtpad') obstacles.push({ layer: e.layer, net: net(e), shape: padShape(e) });
    else if (e.type === 'pcb_plated_hole') {
      const n = net(e),
        hx = e.x + (e.hole_offset_x ?? 0),
        hy = e.y + (e.hole_offset_y ?? 0);
      obstacles.push({ layer: '*', net: n, shape: holePadShape(e) });
      const sw = e.hole_width ?? 0,
        sh = e.hole_height ?? 0,
        along = Math.abs(sw - sh) / 2,
        wide = sw > sh; // (a slot: its line and half its narrow side)
      obstacles.push({
        layer: '*',
        net: null,
        clear: holeGap,
        shape:
          e.hole_diameter == null && along
            ? {
                capsule: {
                  a: { x: hx - (wide ? along : 0), y: hy - (wide ? 0 : along) },
                  b: { x: hx + (wide ? along : 0), y: hy + (wide ? 0 : along) },
                  r: Math.min(sw, sh) / 2,
                },
              }
            : { circle: { x: hx, y: hy, r: (e.hole_diameter ?? Math.max(sw, sh)) / 2 } },
      });
    } else if (e.type === 'pcb_via') {
      obstacles.push({ layer: '*', net: net(e), shape: { circle: { x: e.x, y: e.y, r: e.outer_diameter / 2 } } });
      obstacles.push({
        layer: '*',
        net: net(e),
        clear: holeGap,
        shape: { circle: { x: e.x, y: e.y, r: e.hole_diameter / 2 } },
      }); // (its hole too: a fab measures from it)
    } else if (e.type === 'pcb_hole') {
      // (a slot along its whole length, turned as it is)
      const w = e.hole_width ?? e.hole_diameter,
        h = e.hole_height ?? e.hole_diameter,
        r = Math.min(w, h) / 2,
        along = Math.abs(w - h) / 2,
        t = ((e.ccw_rotation ?? 0) * Math.PI) / 180 + (w > h ? 0 : Math.PI / 2),
        [dx, dy] = [along * Math.cos(t), along * Math.sin(t)];
      const shape =
        along && e.hole_shape !== 'circle'
          ? { capsule: { a: { x: e.x - dx, y: e.y - dy }, b: { x: e.x + dx, y: e.y + dy }, r } }
          : { circle: { x: e.x, y: e.y, r } };
      obstacles.push({ layer: '*', net: null, clear: holeGap, shape });
      if (e.rulecad_keepout)
        obstacles.push({
          layer: '*',
          net: null,
          clear: 0,
          shape: { circle: { x: e.x, y: e.y, r: e.rulecad_keepout } },
        });
    } else if (e.type === 'pcb_trace' && !skip.has(e)) {
      for (const s of segmentsOf(e.route))
        obstacles.push({ layer: s.layer, net: net(e), trace: e, shape: { capsule: { a: s.a, b: s.b, r: s.w / 2 } } });
    }
  }
  return obstacles;
}

/**
 * Each pad's, track's and via's net: the ports its source traces join (and their source nets), followed through
 * pcb_port, so copper of one net is one id. null for copper on no net
 */
export function netsOf(json) {
  const up = new Map(),
    find = (a) => {
      while (up.get(a) !== a) {
        up.set(a, up.get(up.get(a)));
        a = up.get(a);
      }
      return a;
    };
  const join = (a, b) => {
    for (const x of [a, b]) if (!up.has(x)) up.set(x, x);
    up.set(find(a), find(b));
  };
  for (const e of json)
    if (e.type === 'source_trace') {
      const ids = [...(e.connected_source_port_ids || []), ...(e.connected_source_net_ids || [])];
      for (const id of ids) join(ids[0], id);
      join(e.source_trace_id, ids[0] ?? e.source_trace_id);
    }
  const portSource = new Map(json.filter((e) => e.type === 'pcb_port').map((e) => [e.pcb_port_id, e.source_port_id]));
  const traceSource = new Map(
    json.filter((e) => e.type === 'pcb_trace').map((e) => [e.pcb_trace_id, e.source_trace_id]),
  );
  const of = (id) => (id && up.has(id) ? find(id) : null);
  return (e) =>
    e.type === 'pcb_trace'
      ? of(e.source_trace_id)
      : e.type === 'pcb_via'
        ? of(traceSource.get(e.pcb_trace_id))
        : of(portSource.get(e.pcb_port_id));
}

/**
 * A pad's shape as smooth()'s obstacles take it: a circle, a polygon, a pill (a capsule) or a rectangle, turned as
 * the pad is.
 */
export function padShape(e) {
  if (e.shape === 'circle') return { circle: { x: e.x, y: e.y, r: e.radius } };
  if (e.shape === 'polygon') return { polygon: e.points };
  if (e.shape === 'pill' || e.shape === 'rotated_pill') return pill(e.x, e.y, e.width, e.height, e.ccw_rotation ?? 0);
  return rect(e.x, e.y, e.width, e.height, e.shape === 'rotated_rect' ? (e.ccw_rotation ?? 0) : 0);
}
function holePadShape(e) {
  if (e.shape === 'circle') return { circle: { x: e.x, y: e.y, r: e.outer_diameter / 2 } };
  const w = e.rect_pad_width ?? e.outer_width ?? e.outer_diameter,
    h = e.rect_pad_height ?? e.outer_height ?? e.outer_diameter;
  if (e.shape === 'pill' || e.shape === 'oval') return pill(e.x, e.y, w, h, e.ccw_rotation ?? 0);
  return rect(e.x, e.y, w, h, e.ccw_rotation ?? e.rect_ccw_rotation ?? 0);
}
const turn = (x, y, dx, dy, deg) => {
  const t = (deg * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t);
  return { x: x + dx * c - dy * s, y: y + dx * s + dy * c };
};
const rect = (x, y, w, h, deg) => ({
  polygon: [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => turn(x, y, (sx * w) / 2, (sy * h) / 2, deg)),
});
function pill(x, y, w, h, deg) {
  const r = Math.min(w, h) / 2,
    along = Math.max(w, h) / 2 - r,
    wide = w >= h;
  return {
    capsule: {
      a: turn(x, y, wide ? -along : 0, wide ? 0 : -along, deg),
      b: turn(x, y, wide ? along : 0, wide ? 0 : along, deg),
      r,
    },
  };
}
