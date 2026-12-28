// A part's triangles mended for a slicer (@rulecad/model-link): what every file writer here writes.
/**
 * @typedef {import('./model-link.mjs').Triangle} Triangle
 * @typedef {import('./model-link.mjs').Model} Model
 */

/**
 * triangles -> { verts, tris }: corners within a micron merged, zero-area triangles (three corners in a line)
 * dropped, and the part closed. JSCAD's booleans leave T-junctions (a corner of one face in the middle of a
 * neighbour's edge) and lose the odd sliver face, so a part's faces don't join up: Bambu Studio says "manifold = no",
 * splits it into fragments and its repair can fill a legend's letters with sheets. So a triangle with a loose corner
 * lying along its open edge is split there, one corner at a time until none is left, and any pinhole still open (a
 * loop of open edges less than a millimetre round) is closed with a fan. Each part comes out as one closed body per
 * piece (a keycap; each letter). work: a mend budget shared by the parts of one file ({ budget }, spent as it goes),
 * so a file of many parts cannot spend a budget for each (stl, threemf and bambu3mf pass one); on its own a part gets
 * a budget sized from it.
 * @param {Triangle[]} tris @param {{ budget: number }} [work] @returns {{ verts: number[][], tris: number[][] }}
 */
export function mendMesh(tris, work) {
  const MERGE = 1e-3,
    verts = [],
    index = new Map(),
    out = [];
  // The corners are filed in cells MERGE across, each cell's corners under a number made from the cell, mixed with
  // numbers picked afresh for each call: numbers are found far quicker than text (looking up 27 cells as text for every
  // corner was most of the time a large closed part took, 10 s at 320,000 triangles), and an STL made so that many cells
  // share a number can't be made without knowing the mix. Cells sharing a number are told apart by the cell kept with
  // each corner. A cell further out than a whole number can hold exactly (a corner over 2 km away) is filed under its
  // text, as all were before.
  const cellOf = [],
    [s1, s2, s3] = [0, 0, 0].map(() => (Math.random() * 2 ** 32) | 0),
    mix = (h) => {
      h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
      return h ^ (h >>> 16);
    },
    INT = 2 ** 31;
  const cellKey = (x, y, z) =>
    Math.abs(x) < INT && Math.abs(y) < INT && Math.abs(z) < INT
      ? mix(mix(mix(x ^ s1) ^ (y + s2)) ^ (z + s3))
      : `${x},${y},${z}`;
  const at = (v) => {
    // the same corner as one already seen within MERGE (it may sit across a rounding boundary): the first found, the
    // cells looked in from the lowest (x, then y, then z), each in the order its corners came
    const g = [Math.round(v[0] / MERGE), Math.round(v[1] / MERGE), Math.round(v[2] / MERGE)];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const x = g[0] + dx,
            y = g[1] + dy,
            z = g[2] + dz;
          for (const i of index.get(cellKey(x, y, z)) || []) {
            const c = cellOf[i];
            if (
              c[0] === x &&
              c[1] === y &&
              c[2] === z &&
              Math.hypot(verts[i][0] - v[0], verts[i][1] - v[1], verts[i][2] - v[2]) < MERGE
            )
              return i;
          }
        }
    const h = cellKey(g[0], g[1], g[2]);
    if (!index.has(h)) index.set(h, []);
    index.get(h).push(verts.length);
    cellOf.push(g);
    verts.push(v);
    return verts.length - 1;
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (u, w) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const area2 = (ids) => {
    const [a, b, c] = ids.map((i) => verts[i]);
    return Math.hypot(...cross(sub(b, a), sub(c, a)));
  };
  for (const t of tris)
    for (let i = 1; i < t.length - 1; i++) {
      const ids = [at(t[0]), at(t[i]), at(t[i + 1])];
      if (new Set(ids).size === 3 && area2(ids) > 1e-9) out.push(ids);
    }

  // Mend: split a triangle at a loose corner lying along its open edge, one corner at a time, until none is left.
  // The loose corners are filed in 1 mm cells. Each open edge takes the cheapest of three searches: every cell of its
  // box (a short or square-on edge), only the cells its line passes through and their neighbours (a long slanted edge:
  // a corner within TOL of the line is at most one cell off it, so the work grows with the edge's length), or a plain
  // look at every loose corner (few loose corners). (It always searched the box, which grows with the cube of a slanted
  // edge's length: a short link holding one long diagonal triangle froze the writers for minutes.) All three find the
  // same corner: the nearest the line, ties going to the corner first in cell order, as the box search always did.
  // The searches share a work budget sized from the mesh, cells and corners looked at across all passes, so a mesh
  // made to be slow (thousands of long open edges among thousands of loose corners) cannot freeze the writers: once
  // it is spent, the edges left are not mended and are written as they are.
  const TOL = 2e-3,
    CELL = 1,
    cell = (x) => Math.floor(x / CELL);
  let budget = work ? work.budget : 2e6 + 100 * out.length; // cells and corners looked at, across all passes
  // An edge a -> b as one number (the corners are all made by now): a set of numbers is far quicker than one of text.
  // The corners are numbered for it in an order picked afresh for each call (as the cells are mixed above), so a file
  // can't be made whose edges all share a few of the set's slots and slow every look-up.
  const N = verts.length,
    order = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const back = new Array(N);
  order.forEach((o, i) => (back[o] = i));
  const edge = (a, b) => order[a] * N + order[b];
  for (let pass = 0; pass < 50; pass++) {
    const edges = new Set();
    for (const [a, b, c] of out) edges.add(edge(a, b)).add(edge(b, c)).add(edge(c, a));
    const isOpen = (a, b) => !edges.has(edge(b, a)),
      loose = new Set();
    for (const [a, b, c] of out)
      for (const [x, y] of [
        [a, b],
        [b, c],
        [c, a],
      ])
        if (isOpen(x, y)) loose.add(x).add(y);
    if (!loose.size) {
      // Closed: nothing to split, and no pinhole to close. A part with no open edge at the first look (most parts, and
      // every closed STL) is written as merged, with no more work.
      if (!pass) return { verts, tris: out };
      break;
    }
    const grid = new Map(),
      rank = new Map(),
      looseList = [...loose];
    for (const i of looseList) {
      const k = verts[i].map(cell).join(',');
      if (!grid.has(k)) grid.set(k, []);
      rank.set(i, rank.size);
      grid.get(k).push(i);
    }
    // Which of two corners the box search met first: the lower cell (x, then y, then z), then the one filed first
    const before = (i, j) => {
      for (let k = 0; k < 3; k++) {
        const ci = cell(verts[i][k]),
          cj = cell(verts[j][k]);
        if (ci !== cj) return ci < cj;
      }
      return rank.get(i) < rank.get(j);
    };
    // The loose corner along a -> b nearest the line, if any
    const along = (a, b) => {
      const p = verts[a],
        q = verts[b],
        d = sub(q, p),
        len = Math.sqrt(dot(d, d));
      if (!(len * len < Infinity)) return null; // corners too far apart to measure (or not numbers): every corner looked on the line
      let best = null,
        spent = false;
      const consider = (i) => {
        if (i === a || i === b) return;
        const w = sub(verts[i], p),
          t = dot(w, d) / (len * len);
        if (t * len < TOL || (1 - t) * len < TOL) return;
        const off = Math.hypot(...cross(w, d)) / len;
        if (off < TOL && (!best || off < best[1] || (off === best[1] && before(i, best[0])))) best = [i, off];
      };
      const from = p.map(cell),
        to = q.map(cell),
        steps = [0, 1, 2].reduce((s, k) => s + Math.abs(to[k] - from[k]), 0);
      const lo = [0, 1, 2].map((k) => cell(Math.min(p[k], q[k]) - TOL)),
        hi = [0, 1, 2].map((k) => cell(Math.max(p[k], q[k]) + TOL));
      const box = (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1),
        walk = 27 * (steps + 1);
      const cost = Math.min(box, walk, looseList.length);
      if (cost > budget) return null; // the budget is spent: this edge is left open
      budget -= cost;
      if (cost === looseList.length && cost < box && cost < walk) {
        for (const i of looseList) consider(i);
        return best;
      }
      // The grid searches pay for each corner they find in a cell too: many loose corners packed in a few cells would
      // otherwise cost every edge there all of them, with only its cells counted (a few kilobytes of tiny triangles in
      // one cell froze the writers). If the budget runs out part way, the edge is left open.
      const meet = (list) => {
        for (const i of list) {
          if (--budget < 0) {
            spent = true;
            return;
          }
          consider(i);
        }
      };
      if (box <= walk) {
        // a short or square-on edge: its box is fewer cells than the walk
        for (let x = lo[0]; x <= hi[0] && !spent; x++)
          for (let y = lo[1]; y <= hi[1] && !spent; y++)
            for (let z = lo[2]; z <= hi[2] && !spent; z++) meet(grid.get(`${x},${y},${z}`) || []);
        return spent ? null : best;
      }
      // Walk the cells the segment passes through (a 3D grid walk), looking in each and its 26 neighbours once
      const seen = new Set(),
        look = (c) => {
          for (let dx = -1; dx <= 1; dx++)
            for (let dy = -1; dy <= 1; dy++)
              for (let dz = -1; dz <= 1; dz++) {
                const k = `${c[0] + dx},${c[1] + dy},${c[2] + dz}`;
                if (seen.has(k)) continue;
                seen.add(k);
                if (!spent) meet(grid.get(k) || []);
              }
        };
      const c = [...from],
        step = d.map(Math.sign);
      const tMax = [0, 1, 2].map((k) => (d[k] ? ((c[k] + (d[k] > 0 ? 1 : 0)) * CELL - p[k]) / d[k] : Infinity));
      const tDelta = [0, 1, 2].map((k) => (d[k] ? CELL / Math.abs(d[k]) : Infinity));
      look(c);
      for (let n = 0; n < steps; n++) {
        const k = tMax[0] <= tMax[1] ? (tMax[0] <= tMax[2] ? 0 : 2) : tMax[1] <= tMax[2] ? 1 : 2;
        if (c[k] === to[k]) {
          tMax[k] = Infinity;
          n--;
          continue;
        } // rounding: this axis is already at the end cell
        c[k] += step[k];
        tMax[k] += tDelta[k];
        look(c);
      }
      look(to);
      return spent ? null : best;
    };
    let split = 0;
    const n = out.length;
    for (let k = 0; k < n; k++) {
      const t = out[k];
      let pick = null;
      for (let e = 0; e < 3; e++) {
        const a = t[e],
          b = t[(e + 1) % 3];
        if (!isOpen(a, b)) continue;
        const f = along(a, b);
        if (f && (!pick || f[1] < pick[1])) pick = [f[0], f[1], e];
      }
      if (!pick) continue;
      const [v, , e] = pick,
        a = t[e],
        b = t[(e + 1) % 3],
        c = t[(e + 2) % 3];
      out[k] = [a, v, c];
      out.push([v, b, c]);
      split++;
    }
    if (!split) break;
  }
  if (work) work.budget = budget;
  // What's left are pinholes: a sliver face the booleans lost, a loop of open edges a fraction of a millimetre round.
  // Close each with a fan.
  const kept = out.filter((ids) => area2(ids) > 1e-9),
    edges = new Set();
  for (const [a, b, c] of kept) edges.add(edge(a, b)).add(edge(b, c)).add(edge(c, a));
  const next = new Map();
  for (const k of edges) {
    const a = back[Math.floor(k / N)],
      b = back[k % N];
    if (!edges.has(edge(b, a))) next.set(a, b);
  }
  const PINHOLE = 1;
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    const loop = [start];
    for (let v = next.get(start); v !== start && v != null && loop.length < 64; v = next.get(v)) loop.push(v);
    if (next.get(loop[loop.length - 1]) !== start) continue;
    const round = loop.reduce((sum, v, i) => sum + Math.hypot(...sub(verts[loop[(i + 1) % loop.length]], verts[v])), 0);
    if (round > PINHOLE) continue;
    for (let i = 1; i < loop.length - 1; i++) kept.push([loop[0], loop[i + 1], loop[i]]);
    for (const v of loop) next.delete(v);
  }
  return { verts, tris: kept };
}
/**
 * The old name of mendMesh, kept for one release (#490): @rulecad/gears' mesh sets two gears in mesh, and means another
 * thing, so this one is mendMesh.
 * @deprecated use mendMesh
 * @type {typeof mendMesh}
 */
export const mesh = mendMesh;
