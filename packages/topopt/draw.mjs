// Shapes from results: a result's densities drawn as outlines (2D) or a closed surface (3D), refined, made printable and
// reduced, and checked for undercuts and enclosed voids. Nothing here decides the densities, and none of the modules that
// do imports this one: cad keeps an optimisation's densities by the code of regions.mjs and optimise.mjs and of every
// module they import (its densityCode), so a change here draws a kept result again without optimising it again.
import { signedArea } from '@rulecad/fea/geom';
import { buildAxis, processFilter } from './filters.mjs';
import { got } from './words.mjs';
import { refuse } from '@rulecad/fea';

// One guard for the helpers that draw and check a result, so a malformed grid or densities are refused by name rather
// than drawn as nothing or met as JavaScript's own error: whole numbers of cells along each side, a cell size where one
// is needed (h, mm), a solid grid (nz) for what draws solids and a flat one for what draws flat parts, and one density
// a cell, each a number
function checkGrid(what, { nx, ny, nz, h }, density, { h: needsH = false, dim } = {}) {
  const solid = nz != null && nz !== 1;
  if (dim === 3 && nz == null)
    refuse(
      'topopt.grid',
      `${what} draws a solid (3D) result, and this grid has no nz (cells along z): for a flat (2D) result use outlines`,
      { field: 'grid.nz', got: nz },
    );
  if (dim === 2 && solid)
    refuse(
      'topopt.grid',
      `${what} draws a flat (2D) result, and this grid has ${got(nz)} cells along z: for a solid (3D) result use surface`,
      { field: 'grid.nz', got: nz },
    );
  for (const [name, n] of [['nx', nx], ['ny', ny], ...(nz != null ? [['nz', nz]] : [])])
    if (!(Number.isInteger(n) && n >= 1))
      refuse('topopt.grid', `${what}: the grid's ${name} is a whole number of cells, 1 or more (got ${got(n)})`, {
        field: `grid.${name}`,
        got: n,
      });
  if (needsH && !(typeof h === 'number' && h > 0 && Number.isFinite(h)))
    refuse('topopt.grid', `${what}: the grid's h, its cell size, is in mm above 0 (got ${got(h)})`, {
      field: 'grid.h',
      got: h,
    });
  const cells = nx * ny * (nz ?? 1),
    across = [nx, ny, ...(nz != null ? [nz] : [])].join(' × ');
  if (!density || density.length !== cells)
    refuse(
      'topopt.input',
      `${what}: the densities are one a cell, ${cells} for a ${across} grid (got ${density ? density.length : 'none'})`,
      { field: 'density', got: density ? density.length : density },
    );
  for (let e = 0; e < cells; e++)
    if (!Number.isFinite(density[e]))
      refuse(
        'topopt.input',
        `${what}: cell ${e}'s density is not a number (${got(density[e])}): give each cell a density from 0 to 1`,
        { field: `density[${e}]`, got: density[e] },
      );
}

/**
 * Where a result has undercuts: empty cells (below iso) with a solid one between them and the tool's side, along the
 * line to it (or, with parting, to their half's side). What drawFilter prevents, measured on densities as made. From
 * several sides (from: ['+z', '-x']), the cells no side reaches; with tool (radius, cells), also the cells the tool's
 * end can't get to (a pocket narrower than it, an inside corner tighter); with draft (degrees, a mould's), the cells
 * a wall without that draft would leave behind. The same filters as the optimiser's, on the result made solid or empty.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {ArrayLike<number>} density
 * @param {{ from: string | string[], parting?: number, iso?: number, tool?: number, draft?: number }} o
 * @returns {{ count: number, cells: number[] }} the hidden cells (indices)
 */
export function undercuts({ nx, ny, nz = 1 }, density, { from, parting, iso = 0.5, tool, draft }) {
  const size = { nx, ny, nz },
    cast = parting != null || draft;
  // (a plate cut through from +z or -z: every cell a column through it, nothing hidden, unless a tool's size is asked)
  if (!cast && !tool && nz === 1 && [from].flat().some((s) => /^[+-]z$/.test(s))) return { count: 0, cells: [] };
  const f = cast
    ? processFilter(size, { cast: parting != null ? { draw: from, parting } : from, draft })
    : processFilter(size, { mill: from, tool });
  const solid = Float64Array.from(density, (d) => (d >= iso ? 1 : 0)),
    made = f.apply(solid, new Float64Array(solid.length));
  const cells = [];
  for (let e = 0; e < solid.length; e++) if (!solid[e] && made[e] >= 0.5) cells.push(e);
  return { count: cells.length, cells };
}

/**
 * Enclosed voids: empty cells (below iso) that no path of empty cells, face to face, joins to the grid's edge. Powder
 * left in them can't be got out of a powder bed print, nor a core out of a casting. Each void's cells, its volume
 * (mm³, or mm² in 2D) and its centre (mm, from origin).
 * @param {{ nx: number, ny: number, nz?: number, h: number }} size @param {ArrayLike<number>} density
 * @param {{ iso?: number, origin?: number[] }} [o]
 * @returns {{ cells: number[], volume: number, at: number[] }[]}
 */
export function voids({ nx, ny, nz = 1, h }, density, { iso = 0.5, origin } = {}) {
  checkGrid('voids', { nx, ny, nz, h }, density, { h: true });
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    cells = density.length,
    stride = [1, nx, nx * ny];
  const seen = new Uint8Array(cells),
    coord = (e, a) => Math.floor(e / stride[a]) % n[a],
    empty = (e) => density[e] < iso;
  const flood = (seed) => {
    const list = [seed];
    seen[seed] = 1;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      for (let a = 0; a < dim; a++)
        for (const s of [-1, 1]) {
          const c = coord(e, a) + s;
          if (c < 0 || c >= n[a]) continue;
          const f = e + s * stride[a];
          if (!seen[f] && empty(f)) {
            seen[f] = 1;
            list.push(f);
          }
        }
    }
    return list;
  };
  // Everything empty that reaches the edge first; what's left empty is enclosed
  for (let e = 0; e < cells; e++)
    if (!seen[e] && empty(e) && n.some((m, a) => coord(e, a) === 0 || coord(e, a) === m - 1)) flood(e);
  const out = [],
    o = origin || new Array(dim).fill(0);
  for (let e = 0; e < cells; e++)
    if (!seen[e] && empty(e)) {
      const list = flood(e),
        at = n.map((_, a) => o[a] + h * (list.reduce((s, c) => s + coord(c, a), 0) / list.length + 0.5));
      out.push({ cells: list, volume: list.length * h ** dim, at });
    }
  return out;
}

/**
 * The edges of a result at density 0.5 as closed loops in mm (marching squares on the densities averaged to the
 * cells' corners), solid on the left: outer edges counter-clockwise, holes clockwise. Smoothed (Taubin, which keeps
 * the size), simplified, and with loops smaller than minArea (mm²) dropped.
 * @param {{ nx: number, ny: number, nz?: number, h: number }} size a flat grid (nz 1 or left out)
 * @param {ArrayLike<number>} density @param {[number, number]} origin
 * @param {{ smooth?: number, minArea?: number, tolerance?: number }} [options]
 * @returns {[number, number][][]}
 */
export function outlines(
  { nx, ny, nz, h },
  density,
  origin = [0, 0],
  { smooth = 4, minArea = 0, tolerance = h * 0.05 } = {},
) {
  checkGrid('outlines', { nx, ny, nz, h }, density, { h: true, dim: 2 });
  // Corner values, with a ring of empty corners round the outside so every loop closes
  const W = nx + 3,
    H = ny + 3,
    v = new Float64Array(W * H);
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      let s = 0;
      for (const [a, b] of [
        [i - 1, j - 1],
        [i, j - 1],
        [i - 1, j],
        [i, j],
      ])
        if (a >= 0 && a < nx && b >= 0 && b < ny) s += density[b * nx + a];
      v[(j + 1) * W + i + 1] = s / 4;
    }
  const iso = 0.5,
    pos = (i, j) => [origin[0] + (i - 1) * h, origin[1] + (j - 1) * h];
  // Edge keys: horizontal edge from corner (i, j) to (i + 1, j) is "h i j", vertical from (i, j) to (i, j + 1) "v i j"
  const point = new Map(),
    next = new Map();
  const cross = (key, a, b, pa, pb) => {
    if (!point.has(key)) {
      const t = (iso - a) / (b - a);
      point.set(key, [pa[0] + t * (pb[0] - pa[0]), pa[1] + t * (pb[1] - pa[1])]);
    }
    return key;
  };
  for (let j = 0; j < H - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const c = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ],
        val = c.map(([a, b]) => v[b * W + a]),
        inn = val.map((x) => x >= iso);
      const edges = [`h ${i} ${j}`, `v ${i + 1} ${j}`, `h ${i} ${j + 1}`, `v ${i} ${j}`]; // bottom, right, top, left: counter-clockwise
      const crossings = [];
      for (let k = 0; k < 4; k++) {
        const a = k,
          b = (k + 1) % 4;
        if (inn[a] !== inn[b])
          crossings.push({ key: cross(edges[k], val[a], val[b], pos(...c[a]), pos(...c[b])), out: inn[a] });
      }
      if (!crossings.length) continue;
      // Each crossing leaving the solid (going counter-clockwise round the cell) joins the next one entering it; at a
      // saddle, which pairs depends on the middle: solid there joins the two solid corners
      const middle = val.reduce((s, x) => s + x, 0) / 4 >= iso;
      for (let k = 0; k < crossings.length; k++)
        if (crossings[k].out) {
          const m = crossings.length;
          const to = crossings.length === 4 && !middle ? crossings[(k + m - 1) % m] : crossings[(k + 1) % m];
          next.set(crossings[k].key, to.key);
        }
    }
  const loops = [],
    seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    for (let k = start; !seen.has(k); k = next.get(k)) {
      seen.add(k);
      loop.push(point.get(k));
    }
    loops.push(loop);
  }
  return loops
    .map((l) => simplify(taubin(l, smooth), tolerance))
    .filter((l) => l.length >= 3 && Math.abs(area(l)) >= minArea);
}

/**
 * The area of a closed loop in mm², positive if counter-clockwise (@rulecad/fea/geom's signedArea).
 * @type {(loop: [number, number][]) => number}
 */
export const area = signedArea;

// Taubin smoothing on a closed loop: a shrinking step then a growing one, so corners round without the loop shrinking
function taubin(loop, passes, lambda = 0.5, mu = -0.53) {
  let p = loop;
  for (let k = 0; k < passes * 2; k++) {
    const f = k % 2 ? mu : lambda,
      n = p.length;
    p = p.map((q, i) => {
      const a = p[(i + n - 1) % n],
        b = p[(i + 1) % n];
      return [q[0] + f * ((a[0] + b[0]) / 2 - q[0]), q[1] + f * ((a[1] + b[1]) / 2 - q[1])];
    });
  }
  return p;
}

// Drop points that lie within tolerance of the line through their neighbours (one pass, then repeat while it helps)
function simplify(loop, tolerance) {
  let p = loop,
    dropped = true;
  while (dropped && p.length > 3) {
    dropped = false;
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const a = out.length ? out[out.length - 1] : p[(i + p.length - 1) % p.length],
        q = p[i],
        b = p[(i + 1) % p.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
        off = len ? Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / len : 0;
      if (off < tolerance && p.length - (i - out.length) > 3) {
        dropped = true;
        continue;
      }
      out.push(q);
    }
    p = out;
  }
  return p;
}

/**
 * A 3D result's surface at density 0.5: a closed triangle mesh in mm, outward-facing, smoothed (Taubin, which keeps
 * the size). The densities are averaged to the cells' corners, with a layer of empty corners round the outside so the
 * surface closes, and each cube between corners is split into six tetrahedra, all along the same diagonal, so
 * neighbouring cubes cut their shared faces the same way and the surface has no gaps (marching tetrahedra).
 * @param {{ nx: number, ny: number, nz: number, h: number }} size @param {ArrayLike<number>} density @param {number[]} origin
 * Vertices on the grid's outer faces stay where they are as it's smoothed, so a part that fills its space to a face (a
 * base on the bed) keeps that face flat, and the walls rising from it don't lean out.
 * @param {{ smooth?: number, iso?: number, overhang?: { up: string, angle: number, tip?: boolean } }} [options] iso: the
 * density the surface is drawn at (0.5). overhang: the build direction ('+z') and the printer's overhang limit (degrees
 * from vertical): downward bumps left by smoothing are filled, so nothing starts in mid-air when sliced; with tip, faces
 * past the limit are also tipped back to it (off by default: tipping corners leaves dips that slice as islands, and the
 * layers step out no further for it).
 * @returns {{ vertices: number[][], faces: number[][] }}
 */
export function surface({ nx, ny, nz, h }, density, origin = [0, 0, 0], { smooth = 4, iso = 0.5, overhang } = {}) {
  checkGrid('surface', { nx, ny, nz, h }, density, { h: true, dim: 3 });
  const W = nx + 3,
    H = ny + 3,
    D = nz + 3,
    v = new Float64Array(W * H * D),
    id = (i, j, k) => (k * H + j) * W + i;
  // Each corner: the average of the cubes round it that are in the grid (on the grid's faces, only those inside it, so
  // material reaching a face reads as solid there, not half)
  for (let k = 0; k <= nz; k++)
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        let s = 0,
          count = 0;
        for (let c = k - 1; c <= k; c++)
          for (let b = j - 1; b <= j; b++)
            for (let a = i - 1; a <= i; a++)
              if (a >= 0 && a < nx && b >= 0 && b < ny && c >= 0 && c < nz) {
                s += density[(c * ny + b) * nx + a];
                count++;
              }
        v[id(i + 1, j + 1, k + 1)] = s / count;
      }
  const corner = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ];
  const tets = [
    [0, 1, 2, 6],
    [0, 2, 3, 6],
    [0, 3, 7, 6],
    [0, 7, 4, 6],
    [0, 4, 5, 6],
    [0, 5, 1, 6],
  ];
  const pos = (n) => {
    const i = n % W,
      j = Math.floor(n / W) % H,
      k = Math.floor(n / (W * H));
    return [origin[0] + (i - 1) * h, origin[1] + (j - 1) * h, origin[2] + (k - 1) * h];
  };
  const vertices = [],
    faces = [],
    onEdge = new Map();
  const crossing = (a, b) => {
    // the point where the density crosses iso on the edge between corners a and b, shared
    const key = a < b ? a * W * H * D + b : b * W * H * D + a;
    let n = onEdge.get(key);
    if (n === undefined) {
      const t = Math.min(0.999, Math.max(0.001, (iso - v[a]) / (v[b] - v[a]))),
        pa = pos(a),
        pb = pos(b);
      n = vertices.length;
      vertices.push([0, 1, 2].map((q) => pa[q] + t * (pb[q] - pa[q])));
      onEdge.set(key, n);
    }
    return n;
  };
  // A triangle, turned to face away from the solid: its normal pointing from an inside corner towards an outside one
  const emit = (a, b, c, from, to) => {
    const [p, q, r] = [vertices[a], vertices[b], vertices[c]],
      pf = pos(from),
      pt = pos(to);
    const n = [
      (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]),
      (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]),
      (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]),
    ];
    faces.push(n[0] * (pt[0] - pf[0]) + n[1] * (pt[1] - pf[1]) + n[2] * (pt[2] - pf[2]) >= 0 ? [a, b, c] : [a, c, b]);
  };
  for (let k = 0; k < D - 1; k++)
    for (let j = 0; j < H - 1; j++)
      for (let i = 0; i < W - 1; i++) {
        const cube = corner.map(([a, b, c]) => id(i + a, j + b, k + c));
        if (cube.every((n) => v[n] < iso) || cube.every((n) => v[n] >= iso)) continue;
        for (const t of tets) {
          const p = t.map((q) => cube[q]),
            inn = p.filter((n) => v[n] >= iso),
            out = p.filter((n) => v[n] < iso);
          if (inn.length === 1 || inn.length === 3) {
            // one corner apart from the other three: a triangle round it
            const [lone, rest, from, to] =
              inn.length === 1 ? [inn[0], out, inn[0], out[0]] : [out[0], inn, inn[0], out[0]];
            emit(crossing(lone, rest[0]), crossing(lone, rest[1]), crossing(lone, rest[2]), from, to);
          } else if (inn.length === 2) {
            // two and two: a quad, as two triangles
            const [a, b] = inn,
              [c, d] = out,
              q = [crossing(a, c), crossing(a, d), crossing(b, d), crossing(b, c)];
            emit(q[0], q[1], q[2], a, c);
            emit(q[0], q[2], q[3], a, c);
          }
        }
      }
  // Where material reaches the grid's face, the surface closes in the empty layer outside it: those crossings come
  // back onto the face, so it's flat there, and every vertex on a face stays where it is
  const lo = origin,
    hi = [origin[0] + nx * h, origin[1] + ny * h, origin[2] + nz * h],
    near = h * 0.01;
  const pinned = vertices.map((p) => p.map((x, q) => (x < lo[q] + near ? lo[q] : x > hi[q] - near ? hi[q] : null)));
  for (let n = 0; n < vertices.length; n++)
    for (let q = 0; q < 3; q++) if (pinned[n][q] !== null) vertices[n][q] = pinned[n][q];
  // ... and holds still: one on the bed that moved sideways would tip the wall above it out over the edge
  const held = pinned.map((p) => p.some((x) => x !== null));
  // Taubin smoothing: each vertex moves towards its neighbours' average, then back a little further, so the surface
  // rounds off its steps without shrinking
  const nb = vertices.map(() => new Set());
  for (const [a, b, c] of faces) {
    nb[a].add(b).add(c);
    nb[b].add(a).add(c);
    nb[c].add(a).add(b);
  }
  const ring = nb.map((s) => Int32Array.from(s));
  let pts = vertices;
  for (let pass = 0; pass < smooth * 2; pass++) {
    const f = pass % 2 ? -0.53 : 0.5;
    pts = pts.map((p, n) => {
      const r = ring[n];
      if (!r.length) return p;
      const avg = [0, 0, 0];
      for (const m of r) for (let q = 0; q < 3; q++) avg[q] += pts[m][q] / r.length;
      return held[n] ? p : p.map((x, q) => Math.min(hi[q], Math.max(lo[q], x + f * (avg[q] - x))));
    });
  }
  // Printable: faces past the limit tipped back, and downward bumps filled, in turn until neither finds any (each can
  // make work for the other: a filled bump leaves a face sloping more, a tipped face can leave a corner lowest)
  if (overhang) settle({ vertices: pts, faces }, { overhang, lo, hi, held });
  // Welded, then rid of the slivers left where a strip of the surface was pressed flat onto a grid face or edge; after
  // each weld, wherever it joined two pieces of the surface along an edge they are parted again (apart), so the surface
  // stays a closed solid and every sliver can go
  let mesh = apart(weld(pts, faces, h * 1e-7));
  for (let round = 0; round < 8 && unsliver(mesh, h); round++) mesh = apart(weld(mesh.vertices, mesh.faces, h * 1e-7));
  // Last, the pieces that enclose nothing go (a fin of no thickness that the parting left on its own, or a pocket
  // pressed flat onto a grid face): printed, they are nothing, and in the file they are loose bits
  return withoutEmpty(mesh, h);
}

// The surface less its pieces (faces joined by their edges) that enclose no volume: under a billionth of a cell, as a
// triangle and the same triangle facing the other way do, or a closed pocket whose corners all lie in one plane. Each
// piece is closed, so taking one whole leaves every other edge as it was. Corners no face uses any more go too.
// Returns the mesh, as it was when every piece encloses something
function withoutEmpty({ vertices, faces }, h) {
  const N = vertices.length,
    owner = Int32Array.from(faces.keys()),
    root = (i) => {
      while (owner[i] !== i) i = owner[i] = owner[owner[i]];
      return i;
    },
    first = new Map();
  faces.forEach((f, i) => {
    for (let q = 0; q < 3; q++) {
      const a = f[q],
        b = f[(q + 1) % 3],
        k = Math.min(a, b) * N + Math.max(a, b),
        j = first.get(k);
      if (j === undefined) first.set(k, i);
      else owner[root(i)] = root(j);
    }
  });
  // Each piece's volume (six times it, held at its first face), taken about a corner of its first face so that rounding
  // stays small far from the origin
  const volume = new Float64Array(faces.length);
  faces.forEach((f, i) => {
    const r = root(i),
      o = vertices[faces[r][0]],
      p = vertices[f[0]],
      q = vertices[f[1]],
      s = vertices[f[2]],
      p0 = p[0] - o[0],
      p1 = p[1] - o[1],
      p2 = p[2] - o[2],
      q0 = q[0] - o[0],
      q1 = q[1] - o[1],
      q2 = q[2] - o[2],
      s0 = s[0] - o[0],
      s1 = s[1] - o[1],
      s2 = s[2] - o[2];
    volume[r] += p0 * (q1 * s2 - q2 * s1) - p1 * (q0 * s2 - q2 * s0) + p2 * (q0 * s1 - q1 * s0);
  });
  const none = 6e-9 * h ** 3,
    empty = (i) => Math.abs(volume[root(i)]) <= none;
  if (!faces.some((_, i) => empty(i))) return { vertices, faces };
  const index = new Map(),
    out = [],
    kept = [];
  faces.forEach((f, i) => {
    if (empty(i)) return;
    kept.push(
      f.map((v) => {
        if (!index.has(v)) index.set(v, out.push(vertices[v]) - 1);
        return index.get(v);
      }),
    );
  });
  return { vertices: out, faces: kept };
}

// Slivers: triangles with three distinct corners on one line, so no area. Where the surface reaches the grid's faces,
// its crossings are pressed onto them, and a strip of it along a face's edge can end up on that edge's line (a few
// per thousand faces). Each is taken out by flipping its long edge: a sliver a, b, c with b on the line between a and
// c, and the triangle a, c, d across that edge, become a, b, d and b, c, d, which cover what a, c, d covered, facing
// the same way. No corner moves, so a surface without slivers is left exactly as it was. Where the triangle across is
// a sliver too (a strip pressed flat from both sides), b and d are the same point, and the weld after joins them and
// drops both. Where b and d are joined already, by the triangle b, d, c (or d, b, a), c (or a) is a corner of just the
// three triangles round it, all in one plane with the sliver on a line through it: the three become the one triangle
// a, b, d (or b, c, d) and that corner goes, which changes neither the surface's shape nor what it encloses. A needle
// (two corners all but in one place, a millionth of a cell or so apart, too far for the weld) with no area to speak
// of has its short edge collapsed (needle), the one place a corner moves, by under a hundred-thousandth of a cell;
// where that would fold the surface and its corners are in a line, it is flipped instead. Where b, d is joined by
// both those triangles, the four close on each other, a flat tetrahedron enclosing nothing, and go whole. A piece made
// of slivers alone goes whole first (flatPieces). Any other sliver is left. surface() parts the surface where it
// touches itself along an edge (apart) before each call, so every edge here is taken once each way. Edits the faces
// in place; returns how many slivers it took out
function unsliver({ vertices: pts, faces }, h) {
  const d2 = (a, b) => {
    const p = pts[a],
      q = pts[b];
    return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  };
  // Twice a face's area, its edges' lengths squared (opposite each corner), and what kind of sliver it is, if any:
  // 'flat', twice its area under a billionth of its longest edge squared (an angle of a billionth of a radian); or
  // 'needle', twice its area under a hundred-millionth of a cell squared and its shortest edge under a thousandth of
  // its longest (so that edge is under about three millionths of a cell)
  const sliver = (f) => {
    const [p, q, r] = [pts[f[0]], pts[f[1]], pts[f[2]]],
      u0 = q[0] - p[0],
      u1 = q[1] - p[1],
      u2 = q[2] - p[2],
      w0 = r[0] - p[0],
      w1 = r[1] - p[1],
      w2 = r[2] - p[2],
      area2 = Math.hypot(u1 * w2 - u2 * w1, u2 * w0 - u0 * w2, u0 * w1 - u1 * w0),
      e = [d2(f[1], f[2]), d2(f[2], f[0]), d2(f[0], f[1])],
      long = Math.max(...e),
      short = Math.min(...e);
    const flat = long > 0 && area2 <= 1e-9 * long;
    if (area2 <= 1e-8 * h * h && short > 0 && short <= 1e-6 * long) return flat ? 'flat needle' : 'needle';
    return flat ? 'flat' : '';
  };
  if (!faces.some(sliver)) return 0; // (a surface without slivers: nothing to do)
  const N = pts.length,
    key = (a, b) => a * N + b,
    edge = new Map();
  let out = flatPieces(faces, sliver, N);
  let at = null; // each corner's faces, made when a needle is first met
  const join = (i) => {
      for (let q = 0; q < 3; q++) {
        edge.set(key(faces[i][q], faces[i][(q + 1) % 3]), i);
        at?.[faces[i][q]].add(i);
      }
    },
    drop = (i) => {
      for (let q = 0; q < 3; q++) {
        edge.delete(key(faces[i][q], faces[i][(q + 1) % 3]));
        at?.[faces[i][q]].delete(i);
      }
      faces[i] = null;
    };
  faces.forEach((f, i) => f && join(i));
  // Edges two faces take the same way round, where the surface touches itself along an edge: the map above holds one
  // face an edge, so a face with one is left as it is, sliver or not, rather than opened. (A guard: apart() parts every
  // such edge before this runs, unless it's taken more often one way than the other, which drawing never makes)
  const seen = new Set(),
    twice = new Set();
  for (const f of faces)
    for (let q = 0; f && q < 3; q++) {
      const k = key(f[q], f[(q + 1) % 3]);
      if (seen.has(k)) twice.add(k);
      else seen.add(k);
    }
  const stuck = (n) => n >= 0 && faces[n].some((v, q) => twice.has(key(v, faces[n][(q + 1) % 3])));
  // A needle's short edge a, b collapsed onto a, if the surface stays a surface there (a and b share only the two
  // corners across their edge: the link condition, as reduce() keeps it); the faces with both go
  const collapse = (f) => {
    if (!at) {
      at = pts.map(() => new Set());
      faces.forEach((g, n) => g && g.forEach((v) => at[v].add(n)));
    }
    const e = [d2(f[0], f[1]), d2(f[1], f[2]), d2(f[2], f[0])],
      k = e.indexOf(Math.min(...e)),
      [a, b] = [f[k], f[(k + 1) % 3]].sort((x, y) => x - y);
    const ring = (v) => new Set([...at[v]].flatMap((n) => faces[n].filter((x) => x !== v)));
    const ra = ring(a),
      shared = [...ring(b)].filter((x) => x !== a && ra.has(x));
    if (shared.length !== 2 || [...at[a], ...at[b]].some(stuck)) return 0;
    for (const n of [...at[b]]) {
      const g = faces[n];
      drop(n);
      if (!g.includes(a)) {
        faces[n] = g.map((x) => (x === b ? a : x));
        join(n);
      }
    }
    return 1;
  };
  // The face joining x to y to z, going that way round, if there is one
  const face = (x, y, z) => {
    const n = edge.get(key(x, y));
    return n !== undefined && faces[n].includes(z) ? n : -1;
  };
  // A flat sliver a, b, c (b on the line between a and c) flipped with the face across a, c, as above
  const flip = (i) => {
    const f = faces[i],
      across = [d2(f[1], f[2]), d2(f[2], f[0]), d2(f[0], f[1])],
      k = across.indexOf(Math.max(...across)),
      [a, b, c] = [f[(k + 2) % 3], f[k], f[(k + 1) % 3]];
    const j = edge.get(key(a, c));
    if (j === undefined || j === i) return 0;
    const d = faces[j].find((v) => v !== a && v !== c);
    if (d === undefined || d === b) return 0;
    const joined = edge.has(key(b, d)) || edge.has(key(d, b));
    const lone = joined ? [face(b, d, c), face(d, b, a)] : [-1, -1];
    if ((joined && lone[0] < 0 && lone[1] < 0) || [i, j, ...lone].some(stuck)) return 0;
    drop(i);
    drop(j);
    if (lone[0] >= 0 && lone[1] >= 0) {
      // both there: the four faces close on each other, a flat tetrahedron (a, b, c in a line) touching the rest at its
      // corners at most, which encloses nothing and goes whole
      drop(lone[0]);
      drop(lone[1]);
      return 1;
    }
    if (lone[0] >= 0)
      drop(lone[0]); // c goes
    else if (lone[1] >= 0) drop(lone[1]); // a goes
    if (lone[0] < 0) {
      faces[j] = [b, c, d];
      join(j);
    }
    if (lone[1] < 0) {
      faces[i] = [a, b, d];
      join(i);
    }
    return 1;
  };
  for (let i = 0; i < faces.length; i++) {
    const kind = faces[i] ? sliver(faces[i]) : '';
    // (a needle that can't be collapsed without folding the surface, its corners in a line, is flipped instead)
    if (kind.endsWith('needle')) out += collapse(faces[i]) || (kind === 'flat needle' ? flip(i) : 0);
    else if (kind === 'flat') out += flip(i);
  }
  let n = 0;
  for (const f of faces) if (f) faces[n++] = f;
  faces.length = n;
  return out;
}

// A piece of the surface made of slivers alone: a pocket pressed flat onto a grid edge, closed on itself and touching
// the rest at a corner at most (pieces here are faces joined by their edges). It encloses nothing, so it goes whole:
// flipped and folded like the rest, it shrank to one triangle with open edges. Sets its faces to null; returns how
// many it took out
function flatPieces(faces, sliver, N) {
  const owner = Int32Array.from(faces.keys()),
    root = (i) => {
      while (owner[i] !== i) i = owner[i] = owner[owner[i]];
      return i;
    },
    first = new Map();
  faces.forEach((f, i) => {
    for (let q = 0; q < 3; q++) {
      const a = f[q],
        b = f[(q + 1) % 3],
        k = Math.min(a, b) * N + Math.max(a, b),
        j = first.get(k);
      if (j === undefined) first.set(k, i);
      else owner[root(i)] = root(j);
    }
  });
  const real = new Set();
  faces.forEach((f, i) => {
    if (!sliver(f)) real.add(root(i));
  });
  let out = 0;
  faces.forEach((_, i) => {
    if (!real.has(root(i))) {
      faces[i] = null;
      out++;
    }
  });
  return out;
}

// Where the surface touches itself along an edge, two pieces of it meet there: crossings pressed onto a grid face can
// fall in one place, and the weld joins them, so two faces take the edge a, b the same way round (and two the other
// way). Slicers read such a file as not a closed solid and mend it each in its own way. Here the two ends of every such
// edge are parted: round each end, the faces are taken in turn across the edges they share with one face each (a fan),
// and each face taking the edge one way is paired with one taking it the other way, in the same fan where there is one
// (so the fan closes on itself: two solids touching stay two solids, not one joined through a line), else in turn. The
// faces round an end then fall into rings, one for each piece of the surface meeting there; the first ring keeps the
// corner and each other ring gets a corner of its own in the same place. No corner moves and no face is added or
// taken away. A surface where nothing touches is returned as it was. Edits the mesh in place and returns it
function apart(mesh) {
  const { vertices, faces } = mesh,
    N = vertices.length,
    key = (a, b) => a * N + b,
    keys = new Float64Array(faces.length * 3);
  // Edges taken twice the same way found by sorting every face's edges (quicker than a map on a large surface)
  faces.forEach((f, i) => {
    for (let q = 0; q < 3; q++) keys[i * 3 + q] = key(f[q], f[(q + 1) % 3]);
  });
  keys.sort();
  const doubled = [];
  for (let n = 1; n < keys.length; n++)
    if (keys[n] === keys[n - 1] && keys[n] !== doubled.at(-1)) doubled.push(keys[n]);
  if (!doubled.length) return mesh;
  // The faces round their ends, by edge: each edge going one way, the faces that take it so
  const near = new Set(doubled.flatMap((k) => [Math.floor(k / N), k % N])),
    by = new Map();
  faces.forEach((f, i) => {
    if (f.some((v) => near.has(v)))
      for (let q = 0; q < 3; q++) {
        const k = key(f[q], f[(q + 1) % 3]);
        if (by.has(k)) by.get(k).push(i);
        else by.set(k, [i]);
      }
  });
  const all = (a, b) => by.get(key(a, b)) ?? [],
    once = (a, b) => all(a, b).length === 1 && all(b, a).length === 1;
  // Each corner of each face is a slot (3 × face + corner); round each corner of a doubled edge, slots are joined into
  // fans across the edges that two faces share, one each way
  const up = Int32Array.from({ length: faces.length * 3 }, (_, s) => s),
    root = (s) => {
      while (up[s] !== s) s = up[s] = up[up[s]];
      return s;
    },
    slot = (i, v) => i * 3 + faces[i].indexOf(v);
  faces.forEach((f, i) => {
    for (let q = 0; q < 3; q++) {
      const v = f[q],
        p = f[(q + 2) % 3]; // the face's edge p, v: the face across it takes v, p
      if (near.has(v) && once(v, p)) up[root(i * 3 + q)] = root(slot(all(v, p)[0], v));
    }
  });
  // Each doubled edge's faces paired, one each way; each pair then joins the rings round both ends
  const ends = new Set(),
    pairs = [],
    done = new Set();
  for (const k of doubled) {
    const x = Math.floor(k / N),
      y = k % N,
      a = Math.min(x, y),
      b = Math.max(x, y);
    if (done.has(key(a, b))) continue; // (each edge once, whichever way it's doubled)
    done.add(key(a, b));
    const fwd = all(a, b),
      back = all(b, a);
    if (fwd.length !== back.length) continue; // an open edge: nothing to pair (not met in drawing)
    const free = new Set(fwd),
      mate = new Map(); // a face taking b, a: the face taking a, b it's paired with
    for (const end of [a, b])
      for (const r of back) {
        const f = mate.has(r) ? undefined : [...free].find((g) => root(slot(g, end)) === root(slot(r, end)));
        if (f === undefined) continue;
        free.delete(f);
        mate.set(r, f);
      }
    for (const r of back)
      if (!mate.has(r)) {
        const f = free.values().next().value;
        free.delete(f);
        mate.set(r, f);
      }
    for (const [r, f] of mate) pairs.push([r, f, a, b]);
    ends.add(a).add(b);
  }
  for (const [r, f, a, b] of pairs) {
    up[root(slot(r, a))] = root(slot(f, a));
    up[root(slot(r, b))] = root(slot(f, b));
  }
  // The rings round each end: the first keeps the corner, each other one gets a corner of its own in the same place
  const ring = new Map();
  faces.forEach((f, i) =>
    f.forEach((v, q) => {
      if (!ends.has(v)) return;
      const rings = ring.get(v) ?? ring.set(v, new Map()).get(v),
        r = root(i * 3 + q);
      if (!rings.has(r)) rings.set(r, rings.size ? vertices.push(vertices[v].slice()) - 1 : v);
      f[q] = rings.get(r);
    }),
  );
  return mesh;
}

// Corners that ended up in one place (crossings at a grid face, clamped to its corners, then smoothed) merged where a
// face joins them (a zero-length edge collapsed), and the triangles that leaves with no area dropped. Only joined
// corners are merged: two that merely touch are kept apart, so the mesh stays closed and folds nowhere
function weld(pts, faces, tol) {
  const parent = Int32Array.from(pts.keys()),
    root = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    };
  const same = (a, b) =>
    Math.abs(pts[a][0] - pts[b][0]) <= tol &&
    Math.abs(pts[a][1] - pts[b][1]) <= tol &&
    Math.abs(pts[a][2] - pts[b][2]) <= tol;
  for (const f of faces)
    for (let i = 0; i < 3; i++) {
      const a = f[i],
        b = f[(i + 1) % 3];
      if (same(a, b)) parent[root(a)] = root(b);
    }
  const index = new Map(),
    out = [];
  const map = (i) => {
    const r = root(i);
    if (!index.has(r)) {
      index.set(r, out.length);
      out.push(pts[r]);
    }
    return index.get(r);
  };
  const kept = faces.map((f) => f.map(map)).filter((f) => f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]);
  return { vertices: out, faces: kept };
}

/**
 * A surface made printable in place: faces past the overhang limit tipped back to it, and downward bumps filled to
 * where they join the surface round them, in turn until neither finds any. surface() does this as it draws; call it
 * again after moving a mesh's corners (raising an island off the slicer's view, say).
 * @param {{ vertices: number[][], faces: number[][] }} mesh edited in place
 * @param {{ overhang: { up: string, angle: number }, lo: number[], hi: number[], held?: boolean[] }} o lo, hi: the
 *   grid's corners (corners on its faces are pinned); held: corners that must not move (default: those on the faces)
 * @returns {number} how many rounds it took
 */
export function settle({ vertices: pts, faces }, { overhang, lo, hi, held }) {
  const near = 1e-6,
    pinned = held ?? pts.map((p) => p.some((x, q) => x < lo[q] + near || x > hi[q] - near));
  let round = 0;
  for (; round < 20; round++) {
    const tipped = overhang.tip ? steepen(pts, faces, pinned, overhang, lo, hi) : false,
      lifted = fill(pts, faces, pinned, overhang, lo);
    if (!tipped && !lifted) break;
  }
  return round;
}

// Faces past the overhang limit, tipped back to it. Optimised in cubes, a printable slope is a staircase of 45°, and
// smoothing leaves small faces either side of 45°. Each face facing down more steeply than the limit is turned about
// its centre, moving its corners along the build direction only, until it's a little inside the limit: about as much
// material is added as taken away. (Off by default: a corner moved down is a dip, an island when sliced.) A corner shared by several such faces moves by their average; it's repeated until
// none are left. Flat faces (a bridge) and faces held on the grid's sides stay as they are.
function steepen(pts, faces, held, { up, angle }, lo, hi, passes = 200) {
  const q = 'xyz'.indexOf(up[1]),
    s = up[0] === '-' ? -1 : 1,
    [a, b] = [0, 1, 2].filter((x) => x !== q);
  const limit = Math.sin((angle * Math.PI) / 180),
    slope = 1.03 / Math.tan((angle * Math.PI) / 180);
  for (let pass = 0; pass < passes; pass++) {
    const move = new Float64Array(pts.length),
      count = new Uint16Array(pts.length);
    let left = 0;
    for (const f of faces) {
      if (held[f[0]] && held[f[1]] && held[f[2]]) continue;
      const [p, r, t] = f.map((n) => pts[n]),
        u = [r[0] - p[0], r[1] - p[1], r[2] - p[2]],
        w = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
        len = Math.hypot(...n);
      if (!len || (s * n[q]) / len >= -limit) continue;
      // The face's plane as a height along the build direction over the other two: x_q = c + ga x_a + gb x_b
      const ga = -n[a] / n[q],
        gb = -n[b] / n[q],
        g = Math.hypot(ga, gb);
      if (g < 0.05) continue; // flat: a bridge, which turning won't help
      left++;
      const c = [0, 1, 2].map((x) => (p[x] + r[x] + t[x]) / 3),
        k = slope / g;
      for (const m of f) {
        const v = pts[m];
        move[m] += c[q] + k * (ga * (v[a] - c[a]) + gb * (v[b] - c[b])) - v[q];
        count[m]++;
      }
    }
    if (!left) return pass > 0;
    for (let m = 0; m < pts.length; m++)
      if (count[m] && !held[m]) pts[m][q] = Math.min(hi[q], Math.max(lo[q], pts[m][q] + move[m] / count[m]));
  }
  return true;
}

// Downward bumps filled: on the underside, a dip whose every way out leads up (along the build direction) is a bump the
// printer meets from below: its lowest layer has nothing under it, an island. Each such basin is raised to the height
// where it joins the surface round it (a flood from the bed, in order of height, as the depressions of a map are filled
// to their spill points), which leaves a small flat underside there, bridged. The bed's corners, those held on the
// grid's sides, and corners facing up are the sources and stay.
function fill(pts, faces, held, { up }, lo) {
  const q = 'xyz'.indexOf(up[1]),
    s = up[0] === '-' ? -1 : 1,
    near = pts.map(() => new Set()),
    facing = new Float64Array(pts.length);
  for (const f of faces) {
    for (let i = 0; i < 3; i++) {
      near[f[i]].add(f[(i + 1) % 3]);
      near[f[i]].add(f[(i + 2) % 3]);
    }
    const [p, r, t] = f.map((n) => pts[n]),
      u = [0, 1, 2].map((x) => r[x] - p[x]),
      w = [0, 1, 2].map((x) => t[x] - p[x]);
    const nq = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]][q];
    for (const m of f) facing[m] += s * nq;
  }
  const height = (v) => s * v[q],
    level = new Float64Array(pts.length).fill(Infinity),
    done = new Uint8Array(pts.length);
  // A heap of corners by their level, lowest first
  const heap = [],
    push = (n, l) => {
      level[n] = l;
      heap.push([l, n]);
      let i = heap.length - 1;
      while (i > 0) {
        const pa = (i - 1) >> 1;
        if (heap[pa][0] <= heap[i][0]) break;
        [heap[pa], heap[i]] = [heap[i], heap[pa]];
        i = pa;
      }
    };
  const pop = () => {
    const top = heap[0],
      last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const a = 2 * i + 1,
          b = a + 1;
        let m = i;
        if (a < heap.length && heap[a][0] < heap[m][0]) m = a;
        if (b < heap.length && heap[b][0] < heap[m][0]) m = b;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const bed = s > 0 ? lo[q] : null;
  for (let m = 0; m < pts.length; m++)
    if (held[m] || facing[m] >= 0 || (bed !== null && Math.abs(pts[m][q] - bed) < 1e-9) || !near[m].size)
      push(m, height(pts[m]));
  let moved = 0;
  while (heap.length) {
    const [l, n] = pop();
    if (done[n]) continue;
    done[n] = 1;
    if (height(pts[n]) < l - 1e-9) {
      pts[n][q] = s * l;
      moved++;
    } // in a basin: raised to its spill level
    for (const m of near[n])
      if (!done[m]) {
        const lm = Math.max(height(pts[m]), l);
        if (lm < level[m]) push(m, lm);
      }
  }
  return moved > 0;
}

/**
 * A result's densities on a finer grid, so it can be cleaned and drawn at nearer the printer's resolution: each fine
 * cell takes the density interpolated (trilinear, or bilinear in 2D) between the coarse cells' centres round it, so
 * the surface drawn through it lies where the coarse one would, with the steps between coarse cells resolved. Kept
 * cells become kept blocks.
 * @param {{ nx: number, ny: number, nz?: number, h: number }} size @param {ArrayLike<number>} density
 * @param {number} factor fine cells per coarse cell along each axis (a whole number, 1 for no change)
 * @param {{ keep?: ArrayLike<number>, method?: 'linear' | 'nearest', smooth?: number }} [options] keep: cells that always stay, carried to
 *   the fine grid; method: interpolated between coarse centres (linear, default), or each fine cell its coarse cell's
 *   value (nearest: the stairs kept exactly, for the smoother to round); smooth: box-blur passes over the fine cells (0)
 * @returns {{ grid: { nx: number, ny: number, nz?: number, h: number }, density: Float64Array, keep?: Uint8Array }}
 */
export function refine({ nx, ny, nz = 1, h }, density, factor, { keep, method = 'linear', smooth = 0 } = {}) {
  checkGrid('refine', { nx, ny, nz, h }, density, { h: true });
  if (!(Number.isInteger(factor) && factor >= 1))
    refuse(
      'topopt.size',
      `refine: the factor is a whole number of fine cells along each coarse cell, 1 or more (got ${got(factor)})`,
      { field: 'factor', got: factor },
    );
  const f = factor,
    dim = nz > 1 ? 3 : 2,
    n = [nx, ny, nz],
    m = n.map((c, a) => (a < dim ? c * f : c)),
    cells = m[0] * m[1] * m[2];
  const out = new Float64Array(cells),
    fine = keep ? new Uint8Array(cells) : undefined,
    at = (i, j, k) =>
      density[
        (Math.min(nz - 1, Math.max(0, k)) * ny + Math.min(ny - 1, Math.max(0, j))) * nx +
          Math.min(nx - 1, Math.max(0, i))
      ];
  for (let k = 0; k < m[2]; k++)
    for (let j = 0; j < m[1]; j++)
      for (let i = 0; i < m[0]; i++) {
        // The fine cell's centre in coarse-cell units, measured from the coarse centres
        const x = (i + 0.5) / f - 0.5,
          y = (j + 0.5) / f - 0.5,
          z = dim === 3 ? (k + 0.5) / f - 0.5 : 0;
        const i0 = Math.floor(x),
          j0 = Math.floor(y),
          k0 = Math.floor(z),
          tx = x - i0,
          ty = y - j0,
          tz = z - k0;
        let v = 0;
        if (method === 'nearest')
          v = at(Math.floor(i / f), Math.floor(j / f), dim === 3 ? Math.floor(k / f) : 0); // each fine cell its coarse cell's value: the stairs kept
        else
          for (let c = 0; c <= (dim === 3 ? 1 : 0); c++)
            for (let b = 0; b <= 1; b++)
              for (let a = 0; a <= 1; a++)
                v +=
                  at(i0 + a, j0 + b, k0 + c) *
                  (a ? tx : 1 - tx) *
                  (b ? ty : 1 - ty) *
                  (dim === 3 ? (c ? tz : 1 - tz) : 1);
        const e = (k * m[1] + j) * m[0] + i;
        out[e] = v;
        if (fine)
          fine[e] = keep[(Math.floor(k / (dim === 3 ? f : 1)) * ny + Math.floor(j / f)) * nx + Math.floor(i / f)]
            ? 1
            : 0;
      }
  // Smoothed a little (a box over the neighbouring fine cells, smooth passes): the interpolated stairs between coarse
  // cells bulge under the overhang line at each step, and the blur takes the bulges down
  let v = out;
  for (let pass = 0; pass < smooth; pass++) {
    const next = new Float64Array(cells);
    for (let k = 0; k < m[2]; k++)
      for (let j = 0; j < m[1]; j++)
        for (let i = 0; i < m[0]; i++) {
          let sum = 0,
            count = 0;
          for (let c = dim === 3 ? -1 : 0; c <= (dim === 3 ? 1 : 0); c++)
            for (let b = -1; b <= 1; b++)
              for (let a = -1; a <= 1; a++) {
                const ii = i + a,
                  jj = j + b,
                  kk = k + c;
                if (ii >= 0 && ii < m[0] && jj >= 0 && jj < m[1] && kk >= 0 && kk < m[2]) {
                  sum += v[(kk * m[1] + jj) * m[0] + ii];
                  count++;
                }
              }
          next[(k * m[1] + j) * m[0] + i] = sum / count;
        }
    v = next;
  }
  return {
    grid: dim === 3 ? { nx: m[0], ny: m[1], nz: m[2], h: h / f } : { nx: m[0], ny: m[1], h: h / f },
    density: v,
    ...(fine ? { keep: fine } : {}),
  };
}

/**
 * Spikes taken off a result's underside before it's drawn: a solid cell with nothing under it (along the build
 * direction) and too few solid neighbours in its own layer is a hanging point, the start of a jagged edge or an
 * island when sliced; it is emptied, and the layer above is looked at again, until none are left. On a fine grid
 * (refine) this is the printer's own view of the surface. Kept cells stay.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {ArrayLike<number>} density
 * @param {{ up: string, iso?: number, keep?: ArrayLike<number>, thin?: number }} options thin: a hanging cell with
 *   fewer solid neighbours than this in its layer is a spike (default 3 of 8 in 3D, 1 of 2 in 2D)
 * @returns {{ density: Float64Array, emptied: number }}
 */
export function despike({ nx, ny, nz = 1 }, density, { up, iso = 0.5, keep, thin }) {
  checkGrid('despike', { nx, ny, nz }, density);
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    { ax, sign } = buildAxis('despike (up)', up, dim),
    least = thin ?? (dim === 3 ? 3 : 1);
  const stride = [1, nx, nx * ny],
    other = [0, 1, 2].slice(0, dim).filter((a) => a !== ax),
    out = Float64Array.from(density),
    coord = (e, a) => Math.floor(e / stride[a]) % n[a];
  const solid = (e) => out[e] >= iso || (keep && keep[e]);
  let emptied = 0,
    changed = true;
  for (let pass = 0; pass < 50 && changed; pass++) {
    changed = false;
    for (let e = 0; e < out.length; e++) {
      if (!(out[e] >= iso) || (keep && keep[e])) continue;
      const c = coord(e, ax);
      if ((sign > 0 && c === 0) || (sign < 0 && c === n[ax] - 1)) continue; // on the bed
      if (solid(e - sign * stride[ax])) continue; // something straight under it
      let around = 0,
        slots = 0;
      const offs = other.map((a) =>
        [-stride[a], 0, stride[a]].filter((d, i) => {
          const q = coord(e, a);
          return (i === 0 && q > 0) || i === 1 || (i === 2 && q < n[a] - 1);
        }),
      );
      if (offs.length === 1)
        for (const d of offs[0]) {
          if (d) {
            slots++;
            if (solid(e + d)) around++;
          }
        }
      else
        for (const d0 of offs[0])
          for (const d1 of offs[1]) {
            if (d0 || d1) {
              slots++;
              if (solid(e + d0 + d1)) around++;
            }
          }
      if (around < Math.min(least, slots)) {
        out[e] = 0;
        emptied++;
        changed = true;
      }
    }
  }
  return { density: out, emptied };
}

/**
 * A result made printable before it's drawn (printableDensities: the kit's other packages' printable(model, printer)
 * gives findings; this rewrites densities, so it has a name of its own). Built up layer by layer from the bed, a cell denser than iso stays only if
 * something holds it up: a cell kept in the layer below, straight under it or next to that along one axis of the layer
 * (so nothing overhangs by more than 45°: a cell touching one below only at a corner leans 54.7° and is not held), or, within reach cells along its own layer, one that is (a short bridge). Kept regions
 * always stay, and hold up what's above them. Whatever's left hanging (an icicle, a loose bit, a sheet hanging under an
 * edge) is emptied, and with it, layer by layer, whatever rested on it. The optimiser's overhang filter does the same
 * smoothly, on the densities as they're optimised; this is the hard version, on the result as it'll be drawn.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {ArrayLike<number>} density
 * @param {{ up: string, iso?: number, keep?: ArrayLike<number>, reach?: number }} options up: the build direction ('+z',
 *   '-y', …); keep: cells that always stay (non-zero); reach: how many cells a bridge may run out from what holds it
 * @returns {{ density: Float64Array, emptied: number }} the densities, and how many cells were emptied
 */
export function printableDensities({ nx, ny, nz = 1 }, density, { up, iso = 0.5, keep, reach = 0 }) {
  checkGrid('printableDensities', { nx, ny, nz }, density);
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    { ax, sign } = buildAxis('printableDensities (up)', up, dim);
  const stride = [1, nx, nx * ny],
    other = [0, 1, 2].slice(0, dim).filter((a) => a !== ax),
    cells = n.reduce((p, c) => p * c, 1);
  const ok = new Uint8Array(cells),
    out = Float64Array.from(density);
  const solid = (e) => density[e] >= iso || (keep && keep[e]);
  const coord = (e, a) => Math.floor(e / stride[a]) % n[a];
  // The cells of each layer, in build order
  const layers = Array.from({ length: n[ax] }, () => []);
  for (let e = 0; e < cells; e++) {
    const c = coord(e, ax);
    layers[sign > 0 ? c : n[ax] - 1 - c].push(e);
  }
  const near = (e) => {
    // a cell's neighbours in its own layer, along each other axis
    const list = [];
    for (const a of other) {
      const c = coord(e, a);
      if (c > 0) list.push(e - stride[a]);
      if (c < n[a] - 1) list.push(e + stride[a]);
    }
    return list;
  };
  layers.forEach((layer, L) => {
    const queue = [],
      dist = new Map();
    for (const e of layer) {
      if (!solid(e)) continue;
      let held = L === 0 || (keep && keep[e]);
      if (!held) {
        // the cell straight below, and that cell's neighbours along each other axis (not the corner cells: a cell
        // touching another only at a corner leans 54.7°, past 45°): the overhang filter's five cells in 3D, three in 2D
        const below = e - sign * stride[ax];
        held = ok[below] === 1 || near(below).some((q) => ok[q]);
      }
      if (held) {
        ok[e] = 1;
        dist.set(e, 0);
        queue.push(e);
      }
    }
    // Short bridges: solid cells within reach of a held one, along the layer
    for (let i = 0; i < queue.length; i++) {
      const e = queue[i],
        d = dist.get(e);
      if (d >= reach) continue;
      for (const f of near(e))
        if (!ok[f] && solid(f)) {
          ok[f] = 1;
          dist.set(f, d + 1);
          queue.push(f);
        }
    }
  });
  let emptied = 0;
  for (let e = 0; e < cells; e++)
    if (!ok[e] && density[e] >= iso) {
      out[e] = 0;
      emptied++;
    }
  return { density: out, emptied };
}

/**
 * The old name of printableDensities, kept for one release: it takes and gives the same. Every other package's
 * printable(model, printer) gives findings, so this one is to go.
 * @deprecated use printableDensities
 */
export const printable = printableDensities;

/**
 * A closed surface with fewer triangles: its edges collapsed, cheapest first, while every corner stays within
 * tolerance (mm) of the planes of the faces it came from (the quadric error of Garland and Heckbert 1997, each face's
 * plane counted once, so the sum of squares bounds the largest distance). A collapse is refused if it would open or
 * pinch the surface (the two ends must share exactly the two corners across their edge: the link condition of Dey et
 * al. 1999), fold a face over (its normal turning more than about 70°), or leave a sliver of no area. A corner on the
 * grid's faces (lo, hi) only moves within them. With overhang (the build direction and the printer's limit, degrees from
 * vertical), a collapse is refused if it adds to the area of faces hanging past the limit (faces on the bed aside), or
 * leaves a corner lower than all its neighbours off the bed (a tip, which slices as an island). Each collapse moves the
 * kept corner to whichever of its end, the other end or the middle costs least.
 * @param {{ vertices: number[][], faces: number[][] }} mesh closed, faces counter-clockwise from outside
 * @param {{ tolerance: number, overhang?: { up: string, angle: number }, lo?: number[], hi?: number[] }} o
 * @returns {{ vertices: number[][], faces: number[][] }}
 */
export function reduce({ vertices, faces }, { tolerance, overhang, lo, hi }) {
  if (!(tolerance > 0))
    refuse('topopt.size', `reduce: the tolerance is a distance in mm, more than 0 (got ${tolerance})`, {
      field: 'tolerance',
      got: tolerance,
    });
  const V = vertices.map((p) => p.slice()),
    F = faces.map((f) => f.slice()),
    alive = new Uint8Array(F.length).fill(1),
    n = V.length;
  const vf = Array.from({ length: n }, () => new Set());
  F.forEach((f, i) => {
    for (const v of f) vf[v].add(i);
  });
  // Each corner on the grid's faces, as a mask of the six it is on: it may only move within them
  const near = 1e-6,
    pinned = Int32Array.from(V, (p) =>
      lo && hi ? p.reduce((m, x, q) => m | (x < lo[q] + near ? 1 << q : 0) | (x > hi[q] - near ? 8 << q : 0), 0) : 0,
    );
  const ax = overhang ? 'xyz'.indexOf(overhang.up[1]) : -1,
    sign = overhang?.up[0] === '-' ? -1 : 1,
    steep = overhang ? Math.sin((overhang.angle * Math.PI) / 180) + 1e-3 : 0;
  const bed = overhang && lo && hi ? (sign > 0 ? lo[ax] : hi[ax]) : null,
    height = (p) => sign * p[ax];
  const onBed = (p) => bed !== null && Math.abs(p[ax] - bed) < near;
  const normal = (a, b, c) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  };
  // How much of a face hangs past the limit: its area, if it faces down more steeply than the limit and isn't on the bed
  const hanging = (a, b, c) => {
    if (!overhang) return 0;
    const m = normal(a, b, c),
      len = Math.hypot(...m);
    if (!len || (-sign * m[ax]) / len <= steep || (onBed(a) && onBed(b) && onBed(c))) return 0;
    return len / 2;
  };
  // Each corner's quadric: the sum over its faces' planes of (n·p + d)², as the ten numbers of a symmetric 4 × 4
  const Q = Array.from({ length: n }, () => new Float64Array(10));
  F.forEach((f) => {
    const [a, b, c] = f.map((i) => V[i]),
      m = normal(a, b, c),
      len = Math.hypot(...m);
    if (!len) return;
    const [x, y, z] = m.map((t) => t / len),
      d = -(x * a[0] + y * a[1] + z * a[2]),
      k = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
    for (const v of f) for (let i = 0; i < 10; i++) Q[v][i] += k[i];
  });
  const cost = (q, [x, y, z]) =>
    q[0] * x * x +
    2 * q[1] * x * y +
    2 * q[2] * x * z +
    2 * q[3] * x +
    q[4] * y * y +
    2 * q[5] * y * z +
    2 * q[6] * y +
    q[7] * z * z +
    2 * q[8] * z +
    q[9];
  const limit = tolerance * tolerance,
    version = new Int32Array(n),
    dead = new Uint8Array(n);
  const neighbours = (v) => {
    const s = new Set();
    for (const f of vf[v]) for (const w of F[f]) if (w !== v) s.add(w);
    return s;
  };
  // Where an edge's corners would meet, and what it costs: at the end on more of the grid's faces (which stays on all
  // of them), anywhere of the three if both are on the same ones, and nowhere if each is on one the other isn't
  const plan = (a, b) => {
    const pa = pinned[a],
      pb = pinned[b],
      both = pa & pb;
    if (both !== pa && both !== pb) return null;
    const q = Q[a].map((t, i) => t + Q[b][i]),
      mid = V[a].map((t, i) => (t + V[b][i]) / 2);
    const options = pa === pb ? [V[a], V[b], mid] : both === pb ? [V[a]] : [V[b]];
    let best = null;
    for (const p of options) {
      const c = Math.max(0, cost(q, p));
      if (!best || c < best.cost) best = { cost: c, p: p.slice() };
    }
    return best;
  };
  // A binary heap of edges by cost; an entry is stale once either corner has changed since it was made
  const heap = [],
    push = (e) => {
      heap.push(e);
      let i = heap.length - 1;
      while (i) {
        const up = (i - 1) >> 1;
        if (heap[up].cost <= e.cost) break;
        heap[i] = heap[up];
        i = up;
      }
      heap[i] = e;
    };
  const pop = () => {
    const top = heap[0],
      last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1,
          r = l + 1;
        let m = i;
        const at = (k) => (k === i ? last : heap[k]);
        if (l < heap.length && heap[l].cost < at(m).cost) m = l;
        if (r < heap.length && heap[r].cost < at(m).cost) m = r;
        if (m === i) break;
        heap[i] = heap[m];
        i = m;
      }
      heap[i] = last;
    }
    return top;
  };
  const offer = (a, b) => {
    const p = plan(a, b);
    if (p && p.cost <= limit) push({ cost: p.cost, p: p.p, a, b, va: version[a], vb: version[b] });
  };
  for (let v = 0; v < n; v++) for (const w of neighbours(v)) if (v < w) offer(v, w);
  while (heap.length) {
    const e = pop(),
      { a, b, p } = e;
    if (dead[a] || dead[b] || version[a] !== e.va || version[b] !== e.vb) continue;
    const shared = [...vf[a]].filter((f) => vf[b].has(f));
    if (shared.length !== 2) continue;
    const across = new Set(shared.map((f) => F[f].find((v) => v !== a && v !== b))),
      na = neighbours(a),
      nb = neighbours(b);
    if ([...na].filter((v) => nb.has(v)).length !== 2 || [...across].some((v) => !na.has(v) || !nb.has(v))) continue; // the link condition
    // The faces that stay, each with its corners after: none folded over or left without area
    const kept = [...new Set([...vf[a], ...vf[b]])].filter((f) => !shared.includes(f)),
      at = (v) => (v === a || v === b ? p : V[v]);
    let ok = true,
      before = 0,
      after = 0;
    for (const f of kept) {
      const [x, y, z] = F[f],
        was = normal(V[x], V[y], V[z]),
        now = normal(at(x), at(y), at(z)),
        lw = Math.hypot(...was),
        ln = Math.hypot(...now);
      if (ln < 1e-12 || (lw > 0 && (was[0] * now[0] + was[1] * now[1] + was[2] * now[2]) / (lw * ln) < 0.35)) {
        ok = false;
        break;
      }
      before += hanging(V[x], V[y], V[z]);
      after += hanging(at(x), at(y), at(z));
    }
    for (const f of shared) before += hanging(...F[f].map((v) => V[v]));
    if (!ok || after > before + 1e-9) continue;
    // No new tip: the meeting corner, and each corner round it, has a neighbour no higher (or is on the bed)
    if (overhang) {
      const ring = new Set([...na, ...nb]);
      ring.delete(a);
      ring.delete(b);
      const tip = (v, pos, round) =>
        !onBed(pos) && [...round].every((w) => height(w === a || w === b ? p : V[w]) > height(pos) + near);
      if (tip(a, p, ring)) continue;
      let made = false;
      for (const w of ring) {
        const round = new Set([...neighbours(w)].map((u) => (u === b ? a : u)));
        round.delete(w);
        const was = !onBed(V[w]) && [...neighbours(w)].every((u) => height(V[u]) > height(V[w]) + near);
        if (!was && tip(w, V[w], round)) {
          made = true;
          break;
        }
      }
      if (made) continue;
    }
    // Collapse: b into a, a moved to p
    for (const f of shared) {
      alive[f] = 0;
      for (const v of F[f]) vf[v].delete(f);
    }
    for (const f of vf[b]) {
      F[f] = F[f].map((v) => (v === b ? a : v));
      vf[a].add(f);
    }
    vf[b].clear();
    dead[b] = 1;
    V[a] = p;
    pinned[a] |= pinned[b];
    for (let i = 0; i < 10; i++) Q[a][i] += Q[b][i];
    version[a]++;
    for (const w of neighbours(a)) {
      version[w]++;
    }
    for (const w of neighbours(a)) {
      offer(a, w);
      for (const u of neighbours(w)) if (u !== a) offer(w, u);
    }
  }
  const index = new Map(),
    out = [];
  const keep = F.filter((_, i) => alive[i]).map((f) =>
    f.map((v) => {
      if (!index.has(v)) {
        index.set(v, out.length);
        out.push(V[v]);
      }
      return index.get(v);
    }),
  );
  return { vertices: out, faces: keep };
}
