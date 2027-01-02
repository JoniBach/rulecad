// Room on the board: whether a via, or a straight stretch of track, fits at a place clear of the copper and the holes
// there (roomFor); and a track from a pad to the one behind it, on the other side of the board (joinSides).
import { holeSize, padNets, smtBounds } from './board-basics.mjs';
import { holeShape } from './board-shape.mjs';
import { insidePoints, r4, toSegment } from './geometry.mjs';
import { refuse } from './given.mjs';

/**
 * What tells whether a via or a track fits. The lists may grow as copper is laid: each question reads them as they are.
 * @param {object} b the board (its pcb_board)
 * @param {object} o rects: surface pads ({ layer, x, y, w, h }, a turned one's box, with its own corners as points);
 *   circles: holes and vias ({ x, y, r }, or corners as points and the radius round them); segs: tracks ({ a, b, layer, w }, w left out:
 *   width); via: the new via's pad; width: the new track's; clear: the gap to keep
 * @returns {{ edge: (x: number, y: number) => number, viaFree: (x: number, y: number, own: (c: object) => boolean) => boolean, trackFree: (a: object, c: object, layer: string, own: (c: object) => boolean) => boolean }}
 *   edge: how far inside the board; own: which copper the new piece may touch (a via still keeps 0.1 mm off its own
 *   pad, and clear of every hole)
 */
export function roomFor(b, { rects, circles, segs, via, width, clear }) {
  const toSeg = (x, y, a, c) => toSegment({ x, y }, a, c);
  const toPoints = (x, y, pts) =>
    insidePoints(pts, { x, y }) ? 0 : Math.min(...pts.map((p, i) => toSeg(x, y, p, pts[(i + 1) % pts.length])));
  const toRect = (x, y, q) =>
    q.points
      ? toPoints(x, y, q.points)
      : Math.hypot(Math.max(Math.abs(x - q.x) - q.w / 2, 0), Math.max(Math.abs(y - q.y) - q.h / 2, 0));
  const toHole = (x, y, c) => (c.points ? toPoints(x, y, c.points) : Math.hypot(x - c.x, y - c.y));
  const edge = (x, y) => {
    if (!b.outline)
      return Math.min(
        x - (b.center.x - b.width / 2),
        b.center.x + b.width / 2 - x,
        y - (b.center.y - b.height / 2),
        b.center.y + b.height / 2 - y,
      );
    let d = Infinity;
    for (let i = 0; i < b.outline.length; i++)
      d = Math.min(d, toSeg(x, y, b.outline[i], b.outline[(i + 1) % b.outline.length]));
    return insidePoints(b.outline, { x, y }) ? d : -d;
  };
  const viaFree = (x, y, own) =>
    edge(x, y) >= via / 2 + (b.min_board_edge_clearance ?? 0.2) &&
    rects.every((q) => toRect(x, y, q) >= via / 2 + (own(q) ? 0.1 : clear)) &&
    circles.every((c) => toHole(x, y, c) >= c.r + via / 2 + clear) &&
    segs.every((g) => own(g) || toSeg(x, y, g.a, g.b) >= via / 2 + (g.w ?? width) / 2 + clear);
  const trackFree = (a, c, layer, own) => {
    const n = Math.max(2, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 0.05));
    for (let i = 0; i <= n; i++) {
      const x = a.x + ((c.x - a.x) * i) / n,
        y = a.y + ((c.y - a.y) * i) / n;
      if (rects.some((q) => !own(q) && q.layer === layer && toRect(x, y, q) < width / 2 + clear)) return false;
      if (circles.some((q) => !own(q) && toHole(x, y, q) < q.r + width / 2 + clear)) return false;
      if (
        segs.some((g) => !own(g) && g.layer === layer && toSeg(x, y, g.a, g.b) < width / 2 + (g.w ?? width) / 2 + clear)
      )
        return false;
    }
    return true;
  };
  return { edge, viaFree, trackFree };
}

// A plated hole's copper for roomFor: a round pad as a circle, any other by its corners, turned as it is on the board
function platedCopper(e) {
  if (e.outer_diameter != null) return { x: e.x, y: e.y, r: e.outer_diameter / 2 };
  const { w, h } = holeSize({ ...e, rect_ccw_rotation: 0 }),
    t = ((e.rect_ccw_rotation ?? 0) * Math.PI) / 180,
    [c, s] = [Math.cos(t), Math.sin(t)];
  const corners = [[-w, -h], [w, -h], [w, h], [-w, h]]; // prettier-ignore
  return { points: corners.map(([x, y]) => ({ x: e.x + (x * c - y * s) / 2, y: e.y + (x * s + y * c) / 2 })), r: 0 };
}

const holds = (e, p) => {
  const q = smtBounds(e);
  return e.points
    ? insidePoints(e.points, p)
    : Math.abs(p.x - q.x) <= q.w / 2 + 1e-6 && Math.abs(p.y - q.y) <= q.h / 2 + 1e-6;
};
/**
 * The two surface pads a connection joins, where they are one behind the other: on the two sides of the board, each
 * with the other's middle behind its copper. null for any other connection.
 * @param {object[]} json @param {{ a: object, b: object }} c a connection to route, by its two ends
 * @returns {object[] | null}
 */
export function oneBehindOther(json, { a, b }) {
  if (a.layers.length !== 1 || b.layers.length !== 1 || a.layers[0] === b.layers[0]) return null;
  const pads = [a, b].map((q) => json.find((e) => e.type === 'pcb_smtpad' && e.pcb_port_id === q.pcb.pcb_port_id));
  // (each end at its own pad too: a kept escape's end is not)
  return pads.every((e) => e && holds(e, a) && holds(e, b)) ? pads : null;
}

// The ways out of a pad: square to its longest side and along it, the way in from the board's nearest edge first, then
// the two to its sides, and out to the edge last (an edge connector's contact is touched on the stretch by the edge,
// and has its neighbours at its sides)
function waysOut(pad, at, edge) {
  const pts = pad.points ?? [{ x: 0, y: 0 }, { x: 1, y: 0 }], // prettier-ignore
    sides = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length];
      return { x: q.x - p.x, y: q.y - p.y, l: Math.hypot(q.x - p.x, q.y - p.y) };
    }),
    s = sides.reduce((m, q) => (q.l > m.l ? q : m)),
    u = { x: s.x / s.l, y: s.y / s.l };
  const ways = [u, { x: -u.y, y: u.x }, { x: -u.x, y: -u.y }, { x: u.y, y: -u.x }],
    room = ways.map((d) => {
      let r = 0;
      while (edge(at.x + d.x * r, at.y + d.y * r) > 0) r += 0.25;
      return r;
    }),
    out = room.indexOf(Math.min(...room)),
    [left, right] = [(out + 1) % 4, (out + 3) % 4];
  return [(out + 2) % 4, ...(room[left] >= room[right] ? [left, right] : [right, left]), out].map((i) => ways[i]);
}

const REACH = 3; // how far past the two pads the via may stand, and how far to either side of the straight way (mm)
const STEP = 0.1;
/**
 * A track from a pad to the one behind it (oneBehindOther's two), which the autorouter can't draw, its two ends being at
 * one place: straight out of the first, through a via clear of both, and back the same way on the other side. The
 * nearest place with room, by the first way out that has any; refused where none has.
 * @param {object[]} json the board, with every track already on it
 * @param {{ a: object, b: object, t: { width: number }, id: string }} c the connection @param {object[]} pads its two
 * @param {{ clearance?: number }} board
 * @returns {{ route: object[], source_trace_id: string, vias: object[] }}
 */
export function joinSides(json, { a, b, t, id }, pads, board = {}) {
  const el = json.find((e) => e.type === 'pcb_board'),
    nets = padNets(json),
    net = nets.ofPort(a.pcb.pcb_port_id),
    width = t.width,
    via = el.min_via_pad_diameter,
    clear = board.clearance ?? 0.2;
  const { edge, viaFree, trackFree } = roomFor(el, {
    rects: json
      .filter((e) => e.type === 'pcb_smtpad')
      .map((e) => ({ layer: e.layer, net: nets.ofPort(e.pcb_port_id), points: e.points, ...smtBounds(e) })),
    circles: json.flatMap((e) => {
      if (e.type === 'pcb_via') return [{ x: e.x, y: e.y, r: e.outer_diameter / 2, net: nets.ofTrace(e.pcb_trace_id) }];
      if (e.type === 'pcb_hole') {
        const { pts, r } = holeShape(e),
          own = pts.length > 1 ? [{ points: pts, r }] : [];
        return [...own, { x: e.x, y: e.y, r: e.rulecad_keepout ?? r }];
      }
      if (e.type !== 'pcb_plated_hole') return [];
      return [{ ...platedCopper(e), net: nets.ofPort(e.pcb_port_id) }];
    }),
    segs: json
      .filter((e) => e.type === 'pcb_trace')
      .flatMap((e) =>
        e.route.slice(1).flatMap((q, i) => {
          const p = e.route[i];
          if (p.route_type !== 'wire' || q.route_type !== 'wire' || p.layer !== q.layer) return [];
          return [
            { a: p, b: q, layer: p.layer, w: Math.max(p.width ?? 0, q.width ?? 0), net: nets.ofTrace(e.pcb_trace_id) },
          ];
        }),
      ),
    via,
    width,
    clear,
  });
  const own = (c) => c.net === net,
    mine = json.filter((e) => e.type === 'pcb_smtpad' && nets.ofPort(e.pcb_port_id) === net),
    inBoard = (p) => edge(p.x, p.y) >= width / 2 + (el.min_board_edge_clearance ?? 0.2);
  const [sideA, sideB] = [a.layers[0], b.layers[0]],
    n = Math.round(REACH / STEP),
    off = Math.ceil((width / 2 + 0.1) / STEP); // how far past the pads it should be to turn aside, clear of their edge
  for (const d of waysOut(pads[0], a, edge)) {
    const at = (out, side) => ({ x: r4(a.x + d.x * out - d.y * side), y: r4(a.y + d.y * out + d.x * side) });
    // where the straight way leaves the two, and any pad of the net it runs on over (a contact can be in two lengths)
    let past = 0;
    while (mine.some((e) => holds(e, at(past, 0)))) past += STEP;
    const spots = [];
    for (let i = 0; i <= n; i++)
      for (let j = -n; j <= n; j++)
        // (one that turns along the pads' edge only where no other has room)
        spots.push({ out: past + i * STEP, side: j * STEP, far: i + Math.abs(j) + (j && i < off ? 4 * n : 0) });
    for (const s of spots.sort((p, q) => p.far - q.far || Math.abs(p.side) - Math.abs(q.side))) {
      const turn = at(s.out, 0),
        v = at(s.out, s.side);
      if (!viaFree(v.x, v.y, own) || !inBoard(turn)) continue;
      const free = [sideA, sideB].every((l) => trackFree(a, turn, l, own) && trackFree(turn, v, l, own));
      if (!free || !trackFree(b, a, sideB, own)) continue;
      const wire = (p, layer) => ({ route_type: 'wire', x: p.x, y: p.y, width, layer });
      const legs = [a, ...(s.side ? [turn] : []), v],
        back = [...legs].reverse(),
        apart = Math.hypot(b.x - a.x, b.y - a.y) > 1e-6;
      const place = { route_type: 'via', x: v.x, y: v.y, from_layer: sideA, to_layer: sideB };
      const route = [
        ...legs.map((p) => wire(p, sideA)),
        place,
        ...back.map((p) => wire(p, sideB)),
        ...(apart ? [wire(b, sideB)] : []), // (across the second pad's own copper, to its middle)
      ];
      route[0].start_pcb_port_id = a.pcb.pcb_port_id;
      route.at(-1).end_pcb_port_id = b.pcb.pcb_port_id;
      return {
        route,
        source_trace_id: id,
        vias: [
          {
            x: v.x,
            y: v.y,
            hole_diameter: el.min_via_hole_diameter,
            outer_diameter: via,
            layers: ['top', 'bottom'],
            from_layer: sideA,
            to_layer: sideB,
          },
        ],
      };
    }
  }
  const named = (q) =>
      json.find((e) => e.type === 'source_component' && e.source_component_id === q.source.source_component_id).name,
    names = [...new Set([a, b].map((q) => `${named(q)}.${q.source.name}`))];
  return refuse(
    'pcb.unrouted',
    `${names.join(' and ')}: ${names.length > 1 ? 'these pads are' : 'this pin has pads'} one behind the other on the two sides of the board, on one net, and there is no room within ${REACH} mm of them for a via to join them (${via} mm across, on a track ${width} mm wide, each ${clear} mm from other copper): move what is near them, give the net a narrower track, or give the board smaller vias (route_via)`,
    { field: 'board.nets', got: names },
  );
}
