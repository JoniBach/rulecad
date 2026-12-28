// ---------- motion ----------
// Joints between items, so a page (or a tool) can move them: an assembly's hinges, rails and ball joints.
//   motion: { items: [[name, …12?]], joints: [joint], poses: { name: { joint: value } }, pose?, part: [item per place], sequence?: { period, names: [joint], q: [values per frame], kind? } (a gait, played),
//             allow?: [[place, place]], swap?: { pose: [[place, place]] } }
//   An item with 12 numbers sits there (a 3 × 4 transform by rows, as in place); one without is placed by the joint
//   whose child it is. part[n] is the item place n moves with (-1: it never moves); allow pairs may overlap (press fits).
//   swap: in a pose, each part (its place) is drawn as another (a "pose" part's place): the shape it takes there.
//   joint: { id, type, parent (item, -1 the world), child (item), a (the parent's anchor, 12 numbers, in its own
//   frame), b (the child's anchor), dofs: [[min, max, value]], label?, follow?: [joint id, ratio, offset],
//   path?: [[x, y, z], …], cone? }. At value 0 the child's anchor lies on the parent's: same place, same axes.
//   Types and their dofs (angles in degrees, distances in mm, along and about the anchor's z axis): JOINTS below.
const I3 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
// 3 × 4 transforms by rows: m · n, the inverse of a rigid one, and the turns and moves they're made from
/** m · n, two 3 × 4 transforms by rows @param {number[]} m @param {number[]} n @returns {number[]} */
export function mul(m, n) {
  const o = [];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++)
      o.push(m[r * 4] * n[c] + m[r * 4 + 1] * n[4 + c] + m[r * 4 + 2] * n[8 + c] + (c === 3 ? m[r * 4 + 3] : 0));
  return o;
}
/** The inverse of a rigid 3 × 4 transform @param {number[]} m @returns {number[]} */
export function inv(m) {
  const t = [m[3], m[7], m[11]],
    o = [];
  for (let r = 0; r < 3; r++) {
    const row = [m[r], m[4 + r], m[8 + r]];
    o.push(...row, -(row[0] * t[0] + row[1] * t[1] + row[2] * t[2]));
  }
  return o;
}
const D = Math.PI / 180;
const rx = (a) => {
  const c = Math.cos(a * D),
    s = Math.sin(a * D);
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
};
const ry = (a) => {
  const c = Math.cos(a * D),
    s = Math.sin(a * D);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
};
const rz = (a) => {
  const c = Math.cos(a * D),
    s = Math.sin(a * D);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
};
const tz = (d) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, d];
// Turned about x, then y, then z (degrees), as an assembly's rotate
/** @type {(degrees: number[]) => number[]} */
export const turn = ([x, y, z]) => mul(rz(z), mul(ry(y), rx(x)));
/**
 * A frame from where it is, its z axis and the way its x axis points (default: along x, or y if z is along x), as a 3
 * × 4 matrix of 12 numbers, row by row
 * @param {number[]} at @param {number[]} [axis] @param {number[]} [ref] @returns {number[]}
 */
export function frameMatrix(at, axis = [0, 0, 1], ref) {
  const unit = (v) => {
    const l = Math.hypot(...v);
    if (!(l > 1e-12)) throw new Error('an anchor axis has no length');
    return v.map((x) => x / l);
  };
  const z = unit(axis),
    dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2],
    cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  let r = ref || (Math.abs(z[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]);
  const x = unit(r.map((v, k) => v - dot(r, z) * z[k])),
    y = cross(z, x);
  return [x[0], y[0], z[0], at[0], x[1], y[1], z[1], at[1], x[2], y[2], z[2], at[2]];
}
/**
 * The old name of frameMatrix, kept for one release (#490): @rulecad/fea/frame's frame analyses a frame of beams, and
 * means another thing, so this one is frameMatrix.
 * @deprecated use frameMatrix
 * @type {typeof frameMatrix}
 */
export const frame = frameMatrix;
// The turn that takes z to v, the shortest way
function zTo(v) {
  const l = Math.hypot(...v),
    [x, y, z] = v.map((c) => c / l),
    c = z;
  if (c < -1 + 1e-9) return rx(180);
  const k = 1 / (1 + c); // Rodrigues, about z × v = (-y, x, 0)
  return [1 - x * x * k, -x * y * k, x, 0, -x * y * k, 1 - y * y * k, y, 0, -x, -y, c, 0];
}
// Along a polyline (distance s, kept within it): where, with z along the segment there
function along(points, s) {
  let left = Math.max(0, s);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(...d);
    if (left <= l || i === points.length - 1) {
      const f = l ? Math.min(left, l) / l : 0,
        m = zTo(l ? d : [0, 0, 1]);
      m[3] = a[0] + d[0] * f;
      m[7] = a[1] + d[1] * f;
      m[11] = a[2] + d[2] * f;
      return m;
    }
    left -= l;
  }
  return [...I3];
}
/**
 * The length of a path through points [x, y, z], in the points' units.
 * @type {(points: number[][]) => number}
 */
export const pathLength = (points) =>
  points.slice(1).reduce((t, b, i) => t + Math.hypot(b[0] - points[i][0], b[1] - points[i][1], b[2] - points[i][2]), 0);
// The joint types: what each type means, in one table. Adding a type is an entry here (and its tests): the link's
// field table, cad's assemblies and the viewer all read it, by these fields:
//   dofs: the joint's values, each an 'angle' (degrees) or a 'distance' (mm), along and about the anchor's z axis
//   matrix(joint, values): the child's anchor in the parent's anchor frame at those values
//   drive?: 'turn' or 'slide', where the joint has one freedom a motor, a gear or a load works through: a turn takes a
//     torque (N m) and moves in degrees, a slide a force (N) and moves in mm. None where it has more than one, or none
//   axes?: a name for each value where they differ by axis, not by kind (a ball's x, y and z)
//   needs?: the fields a joint of the type must carry (a path joint's path)
//   range?(joint): its values' range where the type sets one (along a path: 0 to the path's length)
//     fixed: no values; revolute: [angle]; prismatic: [distance]; cylindrical: [angle, distance] (turned, then moved);
//     ball: [x, y, z] (turned about x, then y, then z; cone: how far z may tip, in degrees); path: [distance along the
//     path, a polyline in the parent's anchor frame, the child's z along it]
// A link's type is untrusted text: look it up with jointType (an own entry, by its name), never JOINTS[type], so a
// type such as "__proto__" or "constructor" is no type.
/**
 * @typedef {{ dofs: ('angle' | 'distance')[], matrix: (j: any, v: number[]) => number[], drive?: 'turn' | 'slide',
 *   axes?: string, needs?: string[], range?: (j: any) => number[] }} JointType
 */
/** @type {Record<string, JointType>} */
export const JOINTS = {
  fixed: { dofs: [], matrix: () => [...I3] },
  revolute: { dofs: ['angle'], matrix: (j, v) => rz(v[0]), drive: 'turn' },
  prismatic: { dofs: ['distance'], matrix: (j, v) => tz(v[0]), drive: 'slide' },
  cylindrical: { dofs: ['angle', 'distance'], matrix: (j, v) => mul(tz(v[1]), rz(v[0])) },
  ball: { dofs: ['angle', 'angle', 'angle'], matrix: (j, v) => turn(v), axes: 'xyz' },
  path: {
    dofs: ['distance'],
    matrix: (j, v) => along(j.path, v[0]),
    needs: ['path'],
    range: (j) => [0, pathLength(j.path)],
  },
};
/**
 * A joint type by its name, or undefined where there is no such type: an own entry of JOINTS only, so a name off the
 * table's prototype ("__proto__", "constructor", "toString") or a name that is not text is no type.
 * @param {unknown} type @returns {JointType | undefined}
 */
export const jointType = (type) => (typeof type === 'string' && Object.hasOwn(JOINTS, type) ? JOINTS[type] : undefined);
/**
 * Each joint type's values, by kind: { revolute: ['angle'], … }, read from JOINTS (the name links and the viewer have
 * always used).
 * @type {Record<string, string[]>}
 */
export const DOFS = Object.fromEntries(Object.entries(JOINTS).map(([type, t]) => [type, t.dofs]));
/**
 * What a joint does at its values: the child's anchor, in the parent's anchor frame
 * @param {{ id: string, type: string, path?: number[][] }} j @param {number[]} v @returns {number[]}
 */
export function jointMatrix(j, v) {
  const t = jointType(j.type);
  if (!t) throw new Error(`joint ${j.id}: no joint type "${j.type}" (${Object.keys(JOINTS).join(', ')})`);
  return t.matrix(j, v);
}
// Every joint's values: each at its default, then the pose's, then the joints that follow another
//   pose: a name in motion.poses, or { joint: value }; values: [number] per joint, by id
/** @param {{ joints: any[], poses?: Record<string, Record<string, number | number[]>>, pose?: string }} motion @param {string | Record<string, number | number[]> | null} [pose] @returns {Record<string, number[]>} */
export function jointValues(motion, pose) {
  const set =
    typeof pose === 'string' ? motion.poses?.[pose] : pose || (motion.pose ? motion.poses?.[motion.pose] : {});
  if (typeof pose === 'string' && !set)
    throw new Error(`no pose "${pose}" (poses: ${Object.keys(motion.poses || {}).join(', ') || 'none'})`);
  const out = {};
  for (const j of motion.joints) {
    const given = set?.[j.id];
    out[j.id] = given == null ? j.dofs.map((d) => d[2]) : [].concat(given).map(Number);
    if (out[j.id].length !== j.dofs.length)
      throw new Error(`joint ${j.id} (${j.type}) takes ${j.dofs.length} value${j.dofs.length === 1 ? '' : 's'}`);
  }
  const done = new Set(),
    follow = (j, seen = []) => {
      if (!j.follow || done.has(j.id)) return out[j.id];
      if (seen.includes(j.id)) throw new Error(`joints follow each other round: ${[...seen, j.id].join(' → ')}`);
      const [lead, ratio = 1, offset = 0] = j.follow,
        l = motion.joints.find((x) => x.id === lead);
      if (!l) throw new Error(`joint ${j.id} follows "${lead}", which isn't a joint`);
      out[j.id] = follow(l, [...seen, j.id])
        .map((x) => x * ratio + offset)
        .slice(0, j.dofs.length);
      done.add(j.id);
      return out[j.id];
    };
  for (const j of motion.joints) follow(j);
  return out;
}
// Where every item is at these values (jointValues): [12 numbers] per item, a joint's child from its parent
/** @param {{ items: any[][], joints: any[] }} motion @param {Record<string, number[]>} values @returns {number[][]} */
export function placeItems(motion, values) {
  const by = new Map(motion.joints.map((j) => [j.child, j])),
    out = [];
  const at = (i, seen = []) => {
    if (out[i]) return out[i];
    if (i < 0) return I3;
    if (seen.includes(i))
      throw new Error(
        `joints go round in a loop: ${[...seen, i].map((k) => motion.items[k][0]).join(' → ')} (join the loop's last pair with a loops check instead)`,
      );
    const j = by.get(i),
      item = motion.items[i];
    if (!j) {
      if (item.length < 13) throw new Error(`item ${item[0]} has no place and no joint`);
      return (out[i] = item.slice(1, 13));
    }
    return (out[i] = mul(mul(mul(at(j.parent, [...seen, i]), j.a), jointMatrix(j, values[j.id])), inv(j.b)));
  };
  motion.items.forEach((_, i) => at(i));
  return out;
}
