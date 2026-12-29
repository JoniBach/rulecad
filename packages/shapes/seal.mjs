// Seams joined: a JSCAD solid made closed. JSCAD's booleans leave seams where the faces of one piece meet the faces of
// another part way along an edge (a T-junction): the solid looks whole, but an edge on one side of the seam has no edge
// on the other side to pair with. Manifold refuses such a solid as "Not manifold" (so a design on the manifold engine
// falls back to JSCAD), printcheck sees holes and points in mid-air that are not there, and slicers have to repair it.
//   seal(solid, { within })   the solid with every seam joined: corners within `within` mm of each other become one
//     (or up to 30 times as far, where that is what joins the last of them), a face thinner than that goes, and a
//     corner lying on another face's edge is put into that edge. A face that gains corners is cut into triangles
//     round its middle, so every face stays flat and none is a sliver. A solid with no seams comes back as it was.
// @rulecad/flexures keeps a copy of this file, line for line (it does not depend on @rulecad/shapes): its tests hold
// the two the same, so a change here is made there too.
import jscad from '@jscad/modeling';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3), as @jscad/modeling's types name it
 */

const { geom3, poly3 } = jscad.geometries;
// (its own few lines, and not another package's refuse(): the two packages that keep this file share none that has it)
const refused = (text, field, got) => Object.assign(new Error(text), { code: 'shapes.input', field, got });

/**
 * A JSCAD solid with its seams joined, so that every edge of every face has exactly one edge running back along it:
 * a closed solid, as Manifold and slicers need. Nothing moves further than `within`, or where that leaves edges
 * unpaired, up to 30 times as far (0.3 thousandths of a mm by default). A seam it cannot join (two pieces touching
 * along a line, say) is left as it is.
 * @param {object} solid a JSCAD geom3
 * @param {{ within?: number }} [o] within: how near two corners, or a corner and an edge, must be to be joined (mm)
 * @returns {Solid} a JSCAD geom3
 */
export function seal(solid, o = {}) {
  if (o === null) throw refused('seal: its options are an object, { within }, or left out (got null)', 'o', o);
  const { within = 1e-5 } = o;
  if (!geom3.isA(solid)) throw refused('seal: give a JSCAD solid (a geom3)', 'solid', solid);
  if (!(typeof within === 'number' && Number.isFinite(within) && within > 0))
    throw refused(`seal: within is a distance above 0 mm, a number (got ${within})`, 'within', within);
  // JSCAD's booleans leave corners that should be one up to a few hundred-thousandths of a mm apart: joined at
  // `within` first, then a little further each time while edges are still left unpaired, up to 30 times as far. What
  // one pass leaves (the triangles it cut a face into can line up with a seam it could not reach) a second may join
  let now = solid,
    faults = Infinity;
  for (let pass = 0; pass < 3; pass++) {
    const polygons = geom3.toPolygons(now);
    let best = null;
    for (const reach of [1, 3, 10, 30]) {
      const tried = joined(polygons, within * reach);
      if (!tried.faults) return tried.same ? now : tried.solid;
      if (!best || tried.faults < best.faults) best = tried;
    }
    if (best.same || best.faults >= faults) break;
    now = best.solid;
    faults = best.faults;
  }
  return now;
}

// The faces with corners within `within` of each other made one and every T-junction's corner put into its edge:
// { solid, same: nothing needed joining, faults: the edges still unpaired or doubled }
function joined(polygons, within) {
  const { points, id, moved } = corners(within);
  // each face as its corners' numbers, a corner given twice in a row dropped; a face left with under 3, or thinner than
  // `within` (a sliver a boolean left, its corners in a line), has no area: its neighbours' edges are joined instead
  let faces = polygons
    .map((p) => {
      const ids = p.vertices.map(id);
      return ids.filter((v, i) => v !== ids[(i + 1) % ids.length]);
    })
    .filter((f) => f.length >= 3 && !sliver(f, points, within));
  const grown = new Set();
  // A corner put into an edge can leave an edge of its own unpaired (where two seams cross): a few rounds settle it
  for (let round = 0; round < 8; round++) {
    const open = openEdges(faces);
    if (!open.length) break;
    const inserts = onEdges(open, points, within);
    if (!inserts.size) break;
    faces = faces.map((f, n) => {
      const out = [];
      for (let i = 0; i < f.length; i++) {
        out.push(f[i]);
        const add = inserts.get(`${f[i]}>${f[(i + 1) % f.length]}`);
        if (add) {
          out.push(...add);
          grown.add(n);
        }
      }
      return out;
    });
  }
  const faults = unpaired(faces),
    same =
      !grown.size &&
      !moved() &&
      faces.length === polygons.length &&
      faces.every((f, n) => f.length === polygons[n].vertices.length);
  if (same) return { same, faults };
  const at = (i) => [...points[i]],
    out = [];
  faces.forEach((f, n) => {
    if (!grown.has(n)) return out.push(poly3.create(f.map(at)));
    // a face with corners along its edges: triangles from its middle, so none is a sliver of three corners in a line
    const mid = [0, 1, 2].map((k) => f.reduce((s, i) => s + points[i][k], 0) / f.length);
    for (let i = 0; i < f.length; i++) out.push(poly3.create([mid, at(f[i]), at(f[(i + 1) % f.length])]));
  });
  return { solid: geom3.create(out), same, faults };
}

// How many edges have no edge running back along them, or more than one edge either way
function unpaired(faces) {
  const count = new Map();
  for (const f of faces)
    for (let i = 0; i < f.length; i++) {
      const e = `${f[i]}>${f[(i + 1) % f.length]}`;
      count.set(e, (count.get(e) ?? 0) + 1);
    }
  let faults = 0;
  for (const [e, n] of count) {
    const [a, b] = e.split('>');
    if (n !== 1 || count.get(`${b}>${a}`) !== 1) faults++;
  }
  return faults;
}

// Corners numbered, a corner within `within` of one already seen being that one (a grid of cells `within` wide, each
// corner looked for in its own cell and the 26 round it); moved(): whether any corner was taken for another not
// exactly where it is (then the faces must be drawn again from the joined corners, even if nothing else changed)
function corners(within) {
  const cells = new Map(),
    points = [];
  let shifted = false;
  const id = (v) => {
    const g = [0, 1, 2].map((k) => Math.round(v[k] / within));
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          for (const n of cells.get(`${g[0] + i},${g[1] + j},${g[2] + k}`) ?? []) {
            const p = points[n];
            if (Math.abs(p[0] - v[0]) <= within && Math.abs(p[1] - v[1]) <= within && Math.abs(p[2] - v[2]) <= within) {
              if (p[0] !== v[0] || p[1] !== v[1] || p[2] !== v[2]) shifted = true;
              return n;
            }
          }
    const n = points.push([v[0], v[1], v[2]]) - 1,
      key = g.join();
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(n);
    return n;
  };
  return { points, id, moved: () => shifted };
}

// A face no thicker than `within` across its longest edge: twice its area (the length of the sum of its corners'
// cross products) over that edge's length
function sliver(f, points, within) {
  const n = [0, 0, 0];
  let longest = 0;
  for (let i = 0; i < f.length; i++) {
    const a = points[f[i]],
      b = points[f[(i + 1) % f.length]];
    n[0] += a[1] * b[2] - a[2] * b[1];
    n[1] += a[2] * b[0] - a[0] * b[2];
    n[2] += a[0] * b[1] - a[1] * b[0];
    longest = Math.max(longest, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  return Math.hypot(...n) <= within * longest;
}

// The edges (from corner a to corner b) with no edge running back from b to a
function openEdges(faces) {
  const edges = new Set();
  for (const f of faces) for (let i = 0; i < f.length; i++) edges.add(`${f[i]}>${f[(i + 1) % f.length]}`);
  const open = [];
  for (const e of edges) {
    const [a, b] = e.split('>');
    if (!edges.has(`${b}>${a}`)) open.push([+a, +b]);
  }
  return open;
}

// For each open edge, the corners of other open edges lying on it, in order from its start: the T-junctions
function onEdges(open, points, within) {
  const ends = [...new Set(open.flat())].sort((a, b) => points[a][0] - points[b][0]),
    xs = ends.map((n) => points[n][0]),
    reach = 2 * within,
    inserts = new Map();
  const first = (x) => {
    let lo = 0,
      hi = xs.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (xs[m] < x) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  for (const [a, b] of open) {
    const A = points[a],
      B = points[b],
      d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]],
      L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2],
      on = [];
    if (!(L2 > 0)) continue;
    for (let k = first(Math.min(A[0], B[0]) - reach); k < ends.length && xs[k] <= Math.max(A[0], B[0]) + reach; k++) {
      const v = ends[k];
      if (v === a || v === b) continue;
      const P = points[v],
        t = ((P[0] - A[0]) * d[0] + (P[1] - A[1]) * d[1] + (P[2] - A[2]) * d[2]) / L2;
      if (t <= 0 || t >= 1) continue;
      const off = [0, 1, 2].map((q) => A[q] + t * d[q] - P[q]);
      if (off[0] * off[0] + off[1] * off[1] + off[2] * off[2] <= reach * reach) on.push([t, v]);
    }
    if (on.length)
      inserts.set(
        `${a}>${b}`,
        on.sort((p, q) => p[0] - q[0]).map(([, v]) => v),
      );
  }
  return inserts;
}
