// The board's own small geometry, written once for every module (issue #488): lengths to the micron, turns in degrees,
// and union-find for joining pins, tracks and vias into nets. The kit's shared geometry (a point in a polygon, the
// distance from a point to a segment, the gap between two segments) is @rulecad/fea/geom's, as smooth takes it too:
// it takes points as [x, y], and a board's are { x, y }, as Circuit JSON has them, so these pass them over.
import { pointInPolygon, pointSegmentDistance, segmentDistance } from '@rulecad/fea/geom';

/** @typedef {{ x: number, y: number }} Point a point on the board, in mm */

/**
 * A length to the micron (four places of a millimetre), and never -0.
 * @param {number} n @returns {number}
 */
export const r4 = (n) => Math.round(n * 1e4) / 1e4 || 0;
/**
 * A turn in degrees, to a thousandth, as 0 to under 360 (KiCad's text gives turns as strings: they are read as numbers).
 * @param {number | string} deg @returns {number}
 */
export const turnOf = (deg) => (((Math.round(Number(deg) * 1e3) / 1e3) % 360) + 360) % 360;

const xy = (/** @type {Point} */ p) => [p.x, p.y];

/**
 * The least distance from a point to the segment from a to b (to a, when a and b are one point).
 * @param {Point} p @param {Point} a @param {Point} b @returns {number}
 */
export const toSegment = (p, a, b) => pointSegmentDistance(xy(p), xy(a), xy(b));

/**
 * The point on the segment from a to b nearest to c, and how far it is (d), worked as toSegment works it.
 * @param {Point} c @param {Point} a @param {Point} b @returns {{ d: number, p: Point }}
 */
export function nearestOnSegment(c, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l = dx * dx + dy * dy,
    t = l ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / l)) : 0;
  return { d: Math.hypot(c.x - a.x - t * dx, c.y - a.y - t * dy), p: { x: a.x + t * dx, y: a.y + t * dy } };
}

/**
 * The least gap between the segments a-b and c-d: 0 where they cross or touch.
 * @param {Point} a @param {Point} b @param {Point} c @param {Point} d @returns {number}
 */
export const segmentsGap = (a, b, c, d) => segmentDistance(xy(a), xy(b), xy(c), xy(d));

/**
 * Whether a point is inside a polygon (even-odd): one loop of points, or a list of loops (a loop inside another is a
 * hole). A point on an edge may read either way.
 * @param {Point[] | Point[][]} shape @param {Point} p @returns {boolean}
 */
export const insidePoints = (shape, p) =>
  pointInPolygon(
    xy(p),
    shape.length && 'x' in shape[0]
      ? /** @type {Point[]} */ (shape).map(xy)
      : /** @type {Point[][]} */ (shape).map((loop) => loop.map(xy)),
  );

/**
 * @template T
 * @typedef {object} UnionFind sets of things joined together, each named by its root
 * @property {(a: T) => boolean} has whether a is in a set
 * @property {(a: T) => void} add a in a set of its own, if it is in none
 * @property {(a: T) => T} find the root of a's set (a itself when a is in none)
 * @property {(a: T, b: T) => void} join a's set and b's made one, under b's root (each added first if in none)
 */
/**
 * Union-find over any keys (ids, indices): sets joined by join and named by their root.
 * @template T @returns {UnionFind<T>}
 */
export function unionFind() {
  /** @type {Map<T, T>} */
  const up = new Map();
  const find = (/** @type {T} */ a) => {
    // (each step points a at its grandparent: the path halves, and the root is the same)
    while (up.has(a) && up.get(a) !== a) {
      up.set(a, up.get(up.get(a)));
      a = up.get(a);
    }
    return a;
  };
  const add = (/** @type {T} */ a) => {
    if (!up.has(a)) up.set(a, a);
  };
  return {
    has: (a) => up.has(a),
    add,
    find,
    join(a, b) {
      add(a);
      add(b);
      up.set(find(a), find(b));
    },
  };
}

/**
 * A board's nets from its source traces: each trace with the ports and nets it joins, as one set.
 * @param {object[]} json the board's Circuit JSON @returns {UnionFind<string>}
 */
export function traceNets(json) {
  const nets = unionFind();
  for (const t of json)
    if (t.type === 'source_trace') {
      nets.add(t.source_trace_id);
      for (const id of [...(t.connected_source_port_ids || []), ...(t.connected_source_net_ids || [])])
        nets.join(id, t.source_trace_id);
    }
  return nets;
}
