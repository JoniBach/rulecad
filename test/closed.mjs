// Is a solid closed? A test aid with no dependency on Manifold: the solid's corners are merged where they lie within a
// hair of each other, and then every edge of every face must have exactly one face running back along it the other
// way. An edge with nothing on its other side is a hole or a T-junction (a corner of one face lying part way along an
// edge of the next), which Manifold refuses as "Not manifold" and slicers have to repair; an edge with two or more is
// a seam where faces lie on each other.
import jscad from '@jscad/modeling';

const { geom3 } = jscad.geometries;

/**
 * The faces of a JSCAD solid, or a list of faces (each a list of [x, y, z] corners, anticlockwise seen from outside),
 * checked for closure.
 * @param {object | number[][][]} solid
 * @param {{ within?: number }} [o] within: how near two corners must be to count as one (mm)
 * @returns {{ faces: number, edges: number, open: number, doubled: number, examples: number[][][] }}
 *   open: edges with nothing running back along them; doubled: edges that run the same way twice, or back more than
 *   once; examples: the first few faulty edges, as their two ends
 */
export function edgeCheck(solid, { within = 1e-6 } = {}) {
  const faces = Array.isArray(solid) ? solid : geom3.toPolygons(solid).map((p) => p.vertices);
  const cell = new Map(),
    points = [];
  const key = (a, b, c) => `${a},${b},${c}`;
  // one id per corner: a corner within `within` of one already seen is that one
  const id = ([x, y, z]) => {
    const g = [x, y, z].map((v) => Math.round(v / within));
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          for (const n of cell.get(key(g[0] + i, g[1] + j, g[2] + k)) ?? []) {
            const p = points[n];
            if (Math.abs(p[0] - x) <= within && Math.abs(p[1] - y) <= within && Math.abs(p[2] - z) <= within) return n;
          }
    const n = points.push([x, y, z]) - 1,
      k = key(...g);
    if (!cell.has(k)) cell.set(k, []);
    cell.get(k).push(n);
    return n;
  };
  const count = new Map();
  let edges = 0;
  for (const f of faces) {
    const ids = f.map(id);
    for (let i = 0; i < ids.length; i++) {
      const a = ids[i],
        b = ids[(i + 1) % ids.length];
      if (a === b) continue; // a corner given twice: no edge
      edges++;
      count.set(`${a}>${b}`, (count.get(`${a}>${b}`) ?? 0) + 1);
    }
  }
  let open = 0,
    doubled = 0;
  const examples = [];
  for (const [e, n] of count) {
    const [a, b] = e.split('>'),
      back = count.get(`${b}>${a}`) ?? 0;
    const fault = back === 0 ? 'open' : n > 1 || back > 1 ? 'doubled' : null;
    if (!fault) continue;
    if (fault === 'open') open++;
    else doubled++;
    if (examples.length < 4) examples.push([points[+a], points[+b]]);
  }
  return { faces: faces.length, edges, open, doubled, examples };
}

/**
 * Throws, naming what and its faulty edges, unless the solid is closed (see edgeCheck).
 * @param {object | number[][][]} solid @param {string} what @param {{ within?: number }} [o]
 */
export function assertClosed(solid, what, o) {
  const r = edgeCheck(solid, o);
  if (!r.faces) throw new Error(`${what}: no faces at all`);
  if (r.open || r.doubled)
    throw new Error(
      `${what} is not a closed solid: ${r.open} of its ${r.edges} edges have nothing on the other side, ` +
        `${r.doubled} have too much; for instance ${JSON.stringify(r.examples.slice(0, 2))}`,
    );
}
