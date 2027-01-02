// @ts-check
// Printability, from the faces and the printer's rules. Each finding is { level, text, code, ... }, its level 'pass',
// 'info' (a note: neither a pass nor a fault), 'warn' or 'fail'.
//   fits the bed · sits flat on it · a closed solid (slicers need one) · one piece · overhangs past the printer's limit
//   · tips hanging down that start in mid-air
//   flat undersides above the bed: on a built-in breakaway support (one support gap above a surface), or bridges no
//   wider than the printer can span: the widest circle that fits in the underside, measured to the edges that are
//   held up by material below. An underside with no such edge starts in mid-air: it needs support; one held on one
//   side only past a print line, no line the printer can bridge crossing it, is a ledge, which droops. Each underside
//   is taken on its own (the faces at a height joined edge to edge), and one no wider than a print line anywhere is
//   a step of a slope printed in layers, not a bridge.
// Z is up and the bed is z = 0: a design is checked as it will print, so print orientation is part of the design.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Area-weighted normal of a planar polygon (its length is twice the area).
function areaNormal(poly) {
  let n = [0, 0, 0];
  for (let i = 1; i < poly.length - 1; i++)
    n = n.map((c, k) => c + cross(sub(poly[i], poly[0]), sub(poly[i + 1], poly[0]))[k]);
  return n;
}

const OVERHANG_SLACK = 0.5; // degrees
const LINE = 0.42; // mm: the line width when the printer gives none (a 0.4 mm nozzle's usual line)

/**
 * The box around faces.
 * @param {Face[]} polys
 * @returns {{ lo: Point, hi: Point, size: Point }}
 */
/** @typedef {[number, number, number]} Point a corner in mm, Z up */
/** @typedef {Point[]} Face a polygon: three or more corners, counter-clockwise seen from outside */
/** @typedef {{ bed: number | [number, number, number], overhang: number, layer?: number, support_gap?: number, bridge?: number, line?: number, print_gap?: number, foot?: number }} Printer mm and degrees; bed: the build volume, one number for a cube or [x, y, z]; layer and line drive the sliced-layer island check; print_gap and foot (how far the first layer spreads each side) the first-layer check */
/**
 * A finding, in the kit's one shape (finding-type.mjs): its level (pass, info, warn or fail) and words, and for
 * programs a code (print.bridge, fit.gap, …), the numbers behind it, and where it is when that's known: at, a point
 * (the middle of it), and box, the box round the faces it's about, in mm.
 * @typedef {import('./finding-type.mjs').Finding} Finding
 */
/**
 * A finding's level: pass, info, warn or fail.
 * @typedef {import('./finding-type.mjs').Level} Level
 */

/**
 * The box round the faces, in mm: its lowest and highest corners, and its size along x, y and z.
 * @param {Face[]} polys the faces
 * @returns {{ lo: number[], hi: number[], size: number[] }}
 */
export function bounds(polys) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]; // a loop: spreading big models overflows the stack
  for (const p of polys)
    for (const v of p)
      for (let k = 0; k < 3; k++) {
        if (v[k] < lo[k]) lo[k] = v[k];
        if (v[k] > hi[k]) hi[k] = v[k];
      }
  return { lo, hi, size: hi.map((h, k) => h - lo[k]) };
}

/**
 * A JSCAD solid as the list of triangles that check() and the kit's other packages that read a mesh take
 * (@rulecad/fit, @rulecad/model-link): [[[x, y, z] ×3], …] in mm. It reads the solid as plain data (its `polygons`, each a list of
 * `vertices`, and the `transforms` JSCAD keeps beside them until it is asked for them) and so needs no JSCAD of its
 * own: the triangles are the same JSCAD's `geom3.toPolygons` would give, each polygon cut into a fan from its first
 * corner, corners counter-clockwise seen from outside. Give one solid or a list of them (their triangles together).
 * @param {{ polygons: { vertices: number[][] }[], transforms?: number[] } | { polygons: { vertices: number[][] }[], transforms?: number[] }[]} solid
 *   a JSCAD geom3 (from cuboid, union, extrudeLinear, …), or a list of them
 * @returns {Face[]} three corners each, plain numbers
 */
export function triangles(solid) {
  const out = /** @type {Face[]} */ ([]);
  for (const s of Array.isArray(solid) ? solid : [solid]) {
    if (!s || !Array.isArray(s.polygons))
      throw new TypeError(
        'triangles() takes a JSCAD solid (a geom3, such as cuboid() gives) or a list of them: this has no polygons. ' +
          'A 2D shape needs extruding first (extrudeLinear), and a mesh that is already triangles can go to check() as it is',
      );
    const m = s.transforms && s.transforms.length === 16 && !isIdentity(s.transforms) ? s.transforms : null;
    // a transform that mirrors turns a solid inside out unless each face's corners are taken the other way round
    const mirrors =
      !!m &&
      (m[1] * m[6] - m[2] * m[5]) * m[8] + (m[2] * m[4] - m[0] * m[6]) * m[9] + (m[0] * m[5] - m[1] * m[4]) * m[10] < 0;
    for (const poly of s.polygons) {
      const v = (poly.vertices ?? []).map((p) => (m ? place(m, p) : /** @type {Point} */ ([+p[0], +p[1], +p[2]])));
      if (mirrors) v.reverse();
      for (let i = 1; i + 1 < v.length; i++) out.push([v[0], v[i], v[i + 1]]);
    }
  }
  return out;
}

const isIdentity = (/** @type {number[]} */ m) => m.every((x, i) => x === (i % 5 === 0 ? 1 : 0));

// a corner moved by JSCAD's 4 × 4 matrix, kept column by column as JSCAD keeps it
function place(/** @type {number[]} */ m, /** @type {number[]} */ [x, y, z]) {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
  return /** @type {Point} */ ([
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
  ]);
}

// parts ([{ triangles, role }]): when parts print together (a keycap and its inlaid legend), an underside resting on
// another part isn't an overhang, and each part must be closed on its own (their shared faces are inside the print).
// printer: the printer's rules, any printer: { bed, overhang (degrees), layer, support_gap?, bridge?, line? } in mm.
//
// check() runs the checks below, one after another, in the order of PRINT_CHECKS: each is a small function that reads
// the context (printContext: the model, the printer, and what is measured from them once) and returns its findings.
// Where one check leaves something to another (the flat undersides the bridge, ledge and mid-air checks judge are left
// out of the sliced overhang; an underside resting on a support's top is no island), the context carries it by name:
// undersides.resting, judged. No check changes the context or another check's findings; the one step that reads
// findings already made, notedTicks, comes last and is named in check().
/**
 * Is it printable? Findings in plain words, each pass, info (a note), warn or fail.
 * @param {Face[]} polys the model as faces (triangles are fine), Z up, the bed at z = 0
 * @param {Printer} printer the printer's limits
 * @param {{ eps?: number, parts?: { triangles: Face[], role?: 'part' | 'support' }[], slice?: boolean }} [options]
 * @returns {Finding[]}
 */
export function check(polys, printer, options = {}) {
  const ctx = printContext(polys, printer, options); // (a printer it can't read is refused here)
  if (!ctx.polys.length)
    return [
      {
        level: 'fail',
        text: 'nothing to check: the model has no faces (each face is three or more corners, each [x, y, z] in mm)',
        code: 'print.empty',
      },
    ];
  const out = [];
  for (const run of PRINT_CHECKS) {
    const found = run(ctx);
    out.push(...found);
    if (run.ends && found.length) return out; // (a solid inside out: nothing after it reads right)
  }
  return notedTicks(out);
}

// What can't be checked is said at the door, not found out deep inside
// (a list is three sizes, never one or two: [250] read as the number 250 would be held against the width alone)
function refuseUnreadable(printer) {
  const bedOk = (b) =>
    Array.isArray(b) ? b.length === 3 && b.every((x) => typeof x === 'number' && x > 0) : Number(b) > 0;
  if (!bedOk(printer?.bed))
    throw new Error(
      `check(model, printer): the printer's "bed" is needed, a number above 0 or [x, y, z] in mm (got ${JSON.stringify(printer?.bed)}): { bed: 256, overhang: 45, layer: 0.2 }, or bed: [250, 210, 220]`,
    );
  for (const k of ['overhang'])
    if (!(Number(printer?.[k]) > 0))
      throw new Error(
        `check(model, printer): the printer's "${k}" is needed, a number above 0 (got ${JSON.stringify(printer?.[k])}): { bed: 256, overhang: 45, layer: 0.2 }`,
      );
  for (const k of ['layer', 'line', 'bridge', 'support_gap'])
    if (printer[k] != null && !(Number(printer[k]) > 0))
      throw new Error(
        `check(model, printer): the printer's "${k}" must be a number above 0 (got ${JSON.stringify(printer[k])})`,
      );
}

// ---------- the context the checks read ----------

/**
 * What the print checks read: the model and the printer, and what is measured from them once. A check reads it and
 * changes nothing in it. The heavier measures (faces, undersides, levels, judged, prints) are worked out the first
 * time a check asks for one, so a model refused early (inside out) pays for none of them.
 * @typedef {object} PrintContext
 * @property {Face[]} polys the model's faces, those with three or more corners of three numbers each
 * @property {Printer} printer
 * @property {number} eps
 * @property {{ triangles: Face[], role?: 'part' | 'support' }[] | null} parts
 * @property {boolean} slice whether the layers are sliced and checked
 * @property {Point} lo the model's lowest corner
 * @property {Point} size the model's size
 * @property {number} layer the layer height (0.2 mm when the printer gives none)
 * @property {number} gap a breakaway support's gap (support_gap, 0.2 mm when the printer gives none)
 * @property {number} nearBed how near a support's top (or the bed) an underside rests on it
 * @property {number} bridgeMax the longest bridge the printer spans
 * @property {number} line the print line's width
 * @property {number} firstGap how far apart two parts printed in place must stand on the first layer (0: not asked)
 * @property {(face: Face) => boolean} rests whether a face rests on another part printed with it
 * @property {{ base: number, support: number, zs: number[], over: Face[], overBox: { lo: number[], hi: number[] }, flatDown: object[], flatUp: object[], slopeDown: object[], slopeUp: object[] }} faces
 *   the faces sorted: the area flat on the bed, the sloped overhang (its area, heights, faces and box), the flat undersides
 *   above the bed and the flat tops, and the sloped undersides a support may stand under, with the faces that could be its top
 * @property {{ resting: object[], onBed: object[], heldArea: number, restOf: Map<Face, Face[]>, touchOf: Map<Face, Face[]>, levels: Map<string, Face[]> }} undersides
 *   the flat undersides against the supports' tops: those resting on one (whole or in part), those near the bed, and
 *   the rest by height
 * @property {{ kind: 'support' | 'pieces' | 'parts' | 'touching', part?: object, above?: object, below?: object, whole: boolean, area: number, gap: number, box: object, sloped?: boolean }[]} joined
 *   where an underside lies nearer than half a support gap over a top, so that the two print joined: how much of it,
 *   how far apart they are drawn, and whether the top is a support's, another piece of the same part (touching, where
 *   the two are drawn up against each other) or another part's
 * @property {{ z: number, bridges: object[], midAir: object[], ledges: object[], judged: Face[] }[]} levels
 *   each height's undersides measured: its bridges, what starts in mid-air, its ledges
 * @property {Face[]} judged the flat undersides a finding judges: the sliced overhang leaves the layer over each alone
 * @property {{ tris: Face[], shape: object, sliced: object }[]} prints the parts printed (the model whole when it is
 *   one), each with its pieces, their faces and its tips (shape) and its layers (sliced)
 */

/**
 * The context the print checks read (see PrintContext), for running a check alone. A printer it can't read (no bed or
 * overhang, or a size that isn't a number above 0) is refused with an error that says what to give, as check() refuses it.
 * @param {Face[]} polys @param {Printer} printer
 * @param {{ eps?: number, parts?: { triangles: Face[], role?: 'part' | 'support' }[], slice?: boolean }} [options]
 * @returns {PrintContext}
 */
export function printContext(polys, printer, { eps = 1e-3, parts = null, slice = true } = {}) {
  // (here, not only in check(): a check run alone on a printer with no overhang would pass what it can't measure)
  refuseUnreadable(printer);
  polys = (Array.isArray(polys) ? polys : []).filter(
    (p) =>
      Array.isArray(p) &&
      p.length >= 3 &&
      p.every((v) => Array.isArray(v) && v.length >= 3 && v.every(Number.isFinite)),
  );
  const { lo, size } = bounds(polys),
    layer = printer.layer ?? 0.2,
    gap = printer.support_gap ?? 0.2;
  const ctx = {
    polys,
    printer,
    eps,
    parts,
    slice,
    lo,
    size,
    layer,
    gap,
    // (a breakaway gap, or two layers: a part printed in place rests on what is two layers under it as it does on the bed)
    nearBed: Math.max(gap * 1.5, 2 * layer),
    bridgeMax: printer.bridge ?? 5,
    line: printer.line ?? LINE,
    // (the first layer spreads `foot` each side as it is squashed on to the bed: two parts printed in place must stand
    // further apart there than the gap that prints apart higher up, or they print as one)
    firstGap: printer.foot > 0 && printer.print_gap > 0 ? printer.print_gap + 2 * printer.foot : 0,
    rests: restsOn(parts, printer, eps),
  };
  return lazily(ctx, {
    faces: facesOf,
    undersides: undersidesOf,
    joined: joinedOf,
    levels: levelsOf,
    judged: judgedOf,
    prints: printsOf,
  });
}

// Each name's value made by make(target) the first time it is read, and kept
function lazily(target, makers) {
  for (const [name, make] of Object.entries(makers))
    Object.defineProperty(target, name, {
      enumerable: true,
      configurable: true,
      get() {
        const value = make(target);
        Object.defineProperty(target, name, { value, enumerable: true });
        return value;
      },
    });
  return target;
}

const emptyBox = () => ({ lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
// Where a finding is: the box round the faces it's about, { lo, hi } (for a reader to point at)
const grow = (box, p) => {
  for (const v of p)
    for (let k = 0; k < 3; k++) {
      box.lo[k] = Math.min(box.lo[k], v[k]);
      box.hi[k] = Math.max(box.hi[k], v[k]);
    }
  return box;
};
const boxOf = (faces) => faces.reduce((box, p) => grow(box, p), emptyBox());
const mm = (n) => `${Number(n.toFixed(1))}`;
// A finding (a finding's at is a point, the middle of where it is; box is the box round it: one shape across the kit)
const finding = (level, text, code, values, box) => ({
  level,
  text,
  code,
  ...(values && { values }),
  ...(box && Number.isFinite(box.lo?.[0]) ? { at: box.lo.map((x, k) => (x + box.hi[k]) / 2), box } : {}),
});

// Each part's faces filed by where they lie across the bed, on a grid, so a ray straight up meets only those near it
// (a gearbox printed in place has hundreds of thousands of faces: every face against every other is hours)
const CELL = 2,
  cellKey = (i, j) => `${i},${j}`;
function gridOf(s) {
  if (s.grid) return s.grid;
  const g = new Map();
  for (const t of s.tris) {
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity;
    for (const v of t) {
      x0 = Math.min(x0, v[0]);
      x1 = Math.max(x1, v[0]);
      y0 = Math.min(y0, v[1]);
      y1 = Math.max(y1, v[1]);
    }
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        const k = cellKey(i, j);
        if (!g.has(k)) g.set(k, []);
        g.get(k).push(t);
      }
  }
  return (s.grid = g);
}
// Is the point inside one solid? A ray straight up crosses its surface an odd number of times
function inSolid(s, pt, eps) {
  const { box } = s;
  if (pt.some((c, k) => c < box.lo[k] - eps || c > box.hi[k] + eps)) return false;
  let n = 0;
  for (const t of gridOf(s).get(cellKey(Math.floor(pt[0] / CELL), Math.floor(pt[1] / CELL))) || [])
    for (let i = 1; i < t.length - 1; i++) {
      const [a, b, c] = [t[0], t[i], t[i + 1]],
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((pt[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (pt[1] - a[1])) / d,
        v = ((b[0] - a[0]) * (pt[1] - a[1]) - (pt[0] - a[0]) * (b[1] - a[1])) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      if (a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) > pt[2]) n++;
    }
  return n % 2 === 1;
}
// Whether a face rests on another part printed with it: a point a quarter layer under its middle is inside one of the
// parts (a legend on its keycap). With one part or none, nothing does
function restsOn(parts, printer, eps) {
  const solids = (parts || [])
    .filter((p) => p.role !== 'support')
    .map((p) => ({ tris: p.triangles, box: bounds(p.triangles), grid: null }));
  const inPart = (pt) => solids.length > 1 && solids.some((s) => inSolid(s, pt, eps));
  return (p) => {
    const c = [0, 1, 2].map((k) => p.reduce((s, v) => s + v[k], 0) / p.length);
    return inPart([c[0] + 1e-4, c[1] + 2e-4, c[2] - printer.layer / 4]);
  };
}

// A sloped underside that could want a support leans 45° at the least (and half a degree to spare); what follows it from
// below may lean NEAR_PARALLEL further
const SLOPED = Math.cos(((45 + OVERHANG_SLACK) * Math.PI) / 180),
  SLOPED_UNDER = 0.5;

// The faces sorted, one by one: the area flat on the bed, the flat undersides above it, the flat tops, and the faces
// overhanging past the limit (their area, heights and box)
function facesOf({ polys, parts, printer, eps, lo, rests }) {
  let base = 0,
    support = 0;
  const zs = [],
    overBox = emptyBox(),
    over = [],
    flatDown = [],
    flatUp = [],
    slopeDown = [],
    slopeUp = [];
  // A face overhanging past the limit (measured from vertical) points down by more than its sine; half a degree to
  // spare, since booleans tip a 45° chamfer by hundredths of a degree. (Cosine was used before: the same at 45° only.)
  const limit = Math.sin(((printer.overhang + OVERHANG_SLACK) * Math.PI) / 180);
  // (a face turned inside out points the wrong way: a top face turned reads as an underside, a ledge in the air.
  // print.closed says so; here it is left out)
  const turnedFaces = turnedIn(polys, parts, eps);
  for (const [at, p] of polys.entries()) {
    if (turnedFaces.has(at)) continue;
    const n = areaNormal(p),
      area = Math.hypot(...n) / 2,
      nz = n[2] / (2 * area || 1);
    const longest = Math.max(...p.map((v, i) => Math.hypot(...sub(p[(i + 1) % p.length], v))));
    if ((2 * area) / (longest || 1) < HAIRLINE) continue; // a sliver thinner than a hairline (corners nearly in a line, left by a boolean) faces nowhere
    const zmin = Math.min(...p.map((v) => v[2])),
      zmax = Math.max(...p.map((v) => v[2]));
    if (nz < -eps && zmax - lo[2] > eps && rests(p)) continue; // on another part (a legend on its keycap)
    if (nz < -1 + eps && zmax - lo[2] < eps) base += area;
    else if (nz < -1 + eps)
      flatDown.push({ p, z: zmin, area }); // a flat underside above the bed
    else if (nz < -limit) {
      support += area;
      zs.push(zmin, zmax);
      over.push(p);
      grow(overBox, p);
    }
    if (nz < -SLOPED && nz >= -1 + eps) slopeDown.push({ p, area, n });
    if (nz > SLOPED_UNDER) slopeUp.push({ p, n });
    if (nz > 1 - eps) flatUp.push({ p, z: zmax });
  }
  return { base, support, zs, over, overBox, flatDown, flatUp, slopeDown, slopeUp };
}

// Flat undersides: on a breakaway support, near the bed, or left to the bridge, ledge and mid-air measures by height.
// How much of each underside lies over a support's top, seen from above: the underside clipped to the tops a gap
// below it (#407: its centre over one was taken for all of it, so a 40 mm slab on a 14 mm pad was all held). Held
// whole, it is the breakaway's; held in part, it goes on to the bridge, ledge and mid-air checks, which measure it to
// the tops' edges as well as to the walls, across what is left of it outside the tops (d.rest).
// (rested marks each underside with that, here, the once: no check marks anything)
// A top nearer than half a gap holds what is over it too, but not to be snipped off (d.close; joinedOf says which are
// what): it is no breakaway support, and what is over it is no bridge, ledge or start in mid-air either (#1009). So
// does one that touches: two solids drawn up against each other print as one
function undersidesOf({ faces: { flatDown, flatUp }, nearBed, eps, lo, layer, gap }) {
  rested(flatDown, flatUp, nearBed, eps, gap / 2);
  // (whole, but for a hairline round its edge: a support a boolean cut a hair smaller still holds all of it)
  const held = flatDown.filter((d) => d.whole);
  // And the bed is a support too: an underside within a breakaway gap of it (a smoothed base's facets a hair up) is
  // squashed on to it with the first layer, not printed in the air
  const onBed = flatDown.filter((d) => !d.whole && d.z - lo[2] <= nearBed + eps);
  // (held in part: the part over the tops is the breakaway's, as a face held whole is)
  const byBed = new Set(onBed),
    partly = flatDown.filter((d) => d.covered > 0 && !d.whole && !byBed.has(d));
  const resting = [...held, ...partly],
    heldArea = resting.reduce((s, d) => s + d.covered - d.joined, 0);
  // (what is left of a face held in part, outside the tops under it: measured point by point with the face, so that
  // a gap between two supports is found wherever on the face it lies)
  const restOf = new Map(partly.filter((d) => d.rest).map((d) => [d.p, d.rest]));
  // (undersides within a layer of each other are one height: a smoothed surface's facets sit a hair apart)
  const levels = new Map();
  for (const d of flatDown)
    if (!d.whole && !byBed.has(d)) {
      const k = (Math.round(d.z / layer) * layer).toFixed(2);
      if (!levels.has(k)) levels.set(k, []);
      levels.get(k).push(d.p);
    }
  const touchOf = new Map(
    partly.filter((d) => d.joined).map((d) => [d.p, d.close.filter((c) => c.touches).map((c) => c.top)]),
  );
  return { held, onBed, resting, heldArea, restOf, touchOf, levels };
}

// Where an underside lies over a top nearer than half a support gap (d.close), what the two are to each other: a
// support and what it holds (a part of its own, or built into the same solid), two pieces of one part, which the
// one-piece check speaks of (or counts as one, where they touch), or two parts printed together, neither a support
function joinedOf(ctx) {
  const { parts, eps, undersides } = ctx,
    close = [...undersides.resting, ...slopedClose(ctx)].flatMap((d) => d.close.map((c) => ({ d, ...c })));
  if (!close.length) return [];
  // (faces are matched by their corners, not as objects: parts given on their own may be copies of the model's faces)
  const key = cornersKey(eps),
    several = parts && parts.length > 1 ? parts : null,
    partOf = new Map((several ?? []).flatMap((part) => part.triangles.map((p) => [key(p), part]))),
    pieceOf = new Map();
  const pieceIn = (print, p) => {
    if (!pieceOf.has(print))
      pieceOf.set(
        print,
        new Map([...print.shape.facesIn].flatMap(([piece, faces]) => faces.map((f) => [key(f), piece]))),
      );
    return pieceOf.get(print).get(key(p));
  };
  /** @type {(x: any) => PrintContext['joined']} */
  const toEach = ({ d, top, area, gap, touches, angle = 0 }) => {
    // (its share of what is covered: supports that lie over each other hold it once, not once each)
    const share = area * (d.joined / d.close.reduce((s, c) => s + c.area, 0)),
      found = { whole: d.whole && area > hairOf(d.area), area: share, gap, box: sharedBox(d.p, top), sloped: d.sloped },
      [over, under] = [d.p, top].map((p) => partOf.get(key(p)));
    if (several && over !== under) {
      const supports = [over, under].filter((x) => x?.role === 'support').length;
      // (parts printed together may well touch, and their slopes run close on purpose, as a screw's thread in its nut's)
      if ((touches || d.sloped) && supports !== 1) return [];
      return [{ ...found, kind: /** @type {'support' | 'parts'} */ (supports === 1 ? 'support' : 'parts') }];
    }
    const part = several ? ctx.prints.find((x) => x.tris === over?.triangles) : ctx.prints[0];
    if (!part) return []; // (within a support: it is all snipped off together)
    const [above, below] = [d.p, top].map((p) => pieceIn(part, p));
    if (above !== below && above?.volume > 0 && below?.volume > 0)
      return [
        { ...found, kind: /** @type {'touching' | 'pieces'} */ (touches ? 'touching' : 'pieces'), part, above, below },
      ];
    // (a slit no wider than a hairline in one solid is a seam a boolean left, as closed() has it; and a slope's two sides
    // that are not parallel are a notch that comes to a point)
    return gap > HAIRLINE && angle < NOTCH ? [{ ...found, kind: /** @type {const} */ ('support') }] : [];
  };
  return close.flatMap(toEach);
}

const NOTCH = (2.5 * Math.PI) / 180; // two sides of one solid further than this from parallel are a notch

// Each sloped underside against what lies less than half a support gap under it, as rested() has the flat ones, but with
// the gap measured square to the slope: straight up it reads wider than it is (#1109). Only faces that follow the slope
// count, near enough to parallel that they stay that close over a print line: a block's edge that comes near a slope
// touches it along a line, which snaps. Gives the undersides that have any, each with its close tops
function slopedClose({ lo, size, eps, gap, line, faces: { slopeDown, slopeUp } }) {
  if (!slopeDown.length || !slopeUp.length) return [];
  const half = gap / 2 - eps,
    reach = gap / 2 / SLOPED,
    most = Math.atan(gap / 2 / line),
    boxes = slopeUp.map(({ p, n }) => ({ p, n, box: boxOf([p]) })),
    hi = size.map((s, k) => lo[k] + s),
    lengths = boxes.map(({ box }) => Math.max(...box.hi.map((h, k) => h - box.lo[k]))),
    { file, take } = cubes(boxes, 2 * cubeSide(lengths, lo, hi, line), lo, hi);
  for (const [n, { box }] of boxes.entries()) file(n, ...box.lo, ...box.hi);
  const out = [],
    near = [];
  for (const d of slopeDown) {
    const box = boxOf([d.p]),
      long = Math.hypot(...d.n),
      down = -d.n[2] / long, // how much of a gap straight up is square to the slope
      close = [];
    near.length = 0;
    take(box.lo[0], box.lo[1], box.lo[2] - reach, box.hi[0], box.hi[1], box.hi[2] + eps, near);
    for (const u of near) {
      if ([0, 1].some((k) => u.box.lo[k] >= box.hi[k] || u.box.hi[k] <= box.lo[k])) continue;
      if (u.box.hi[2] < box.lo[2] - reach || u.box.lo[2] > box.hi[2] + eps) continue;
      const angle = Math.acos(Math.min(1, -vdot(d.n, u.n) / (long * Math.hypot(...u.n))));
      if (angle > most) continue;
      const over = (v) => (heightOn(d, v) - heightOn(u, v)) * down; // the gap at a point seen from above
      const within = clipped(overlapping(d.p, u.p), (v) => over(v) + eps),
        shared = clipped(within, (v) => half - over(v));
      const area = flatArea(shared) / down;
      if (area <= SPECK) continue;
      const least = Math.max(0, Math.min(...shared.map(over)));
      close.push({ top: u.p, area, gap: least, touches: shared.every((v) => over(v) <= eps), angle });
    }
    if (!close.length) continue;
    const covered = close.reduce((s, c) => s + c.area, 0),
      joined = Math.min(d.area, covered);
    out.push({ p: d.p, area: d.area, close, joined, whole: d.area - joined <= hairOf(d.area), sloped: true });
  }
  return out;
}

// The height of a face's plane over a point seen from above
const heightOn = ({ p, n }, v) => p[0][2] - (n[0] * (v[0] - p[0][0]) + n[1] * (v[1] - p[0][1])) / n[2];

// The part of a convex outline where f, which changes evenly across it, is 0 or more
function clipped(poly, f) {
  return poly.flatMap((v, k) => {
    const w = poly[(k + 1) % poly.length],
      [a, b] = [f(v), f(w)],
      t = a / (a - b);
    return [...(a >= 0 ? [v] : []), ...(a >= 0 !== b >= 0 ? [v.map((c, i) => c + t * (w[i] - c))] : [])];
  });
}

// A face's corners as a key, to within eps
const cornersKey = (eps) => (/** @type {Face} */ p) =>
  p.map((v) => v.map((c) => Math.round(c / eps)).join(',')).join('|');

// What two faces' boxes share, seen from above, from the one's height to the other's
function sharedBox(p, q) {
  const [a, b] = [boxOf([p]), boxOf([q])];
  return {
    lo: [Math.max(a.lo[0], b.lo[0]), Math.max(a.lo[1], b.lo[1]), Math.min(a.lo[2], b.lo[2])],
    hi: [Math.min(a.hi[0], b.hi[0]), Math.min(a.hi[1], b.hi[1]), Math.max(a.hi[2], b.hi[2])],
  };
}

// Each height's undersides measured, underside by underside: the faces at the height joined where they touch, each
// group a bridge (its span), a ledge (how far it reaches past what holds it on one side only) or a start in mid-air.
// A group narrower than a print line is none of them (a step of a slope cut in layers): it is left out, and of judged
function levelsOf(ctx) {
  const { polys, printer, eps, nearBed, bridgeMax, line, layer } = ctx,
    { flatUp } = ctx.faces,
    { levels, restOf, touchOf } = ctx.undersides;
  // The top edges of walls that reach a level from below: an underside's edge lying along one is held up there (see
  // wallEdgesAt)
  const steep = Math.cos(((90 - printer.overhang - 1) * Math.PI) / 180);
  return [...levels].map(([key, level]) => {
    const z = Number(key),
      walls = wallEdgesAt(polys, z, layer / 2 + eps, eps, steep), // (the level's faces lie within half a layer of it)
      found = { z, bridges: [], midAir: [], ledges: [], judged: [] };
    for (const group of regionsOf(level, eps)) {
      const at = boxOf(group);
      if (Math.min(at.hi[0] - at.lo[0], at.hi[1] - at.lo[1]) < line - eps) continue; // a sliver narrower than a print line: the slicer lays nothing there
      // (read to within WIDEST_TOLERANCE, however the underside is cut into triangles: #856)
      const wide = spans(group, () => true, [], bridgeMax, [], Infinity, { enough: line })?.span ?? 0;
      if (wide < line - eps) continue; // no wider than a line anywhere (a step of a slope cut in layers, a chamfer's tread): one layer's overhang, which the perimeter takes in its stride
      found.judged.push(...group);
      // (breakaway supports' tops, and what a part printed in place rests on; and those that touch this underside. Not
      // any top at its height, which may be another part of the same solid, off to the side of it. The wall under a
      // touching top is left to that top: an edge of the underside that only begins along it is not held past it)
      const touching = group.flatMap((p) => touchOf.get(p) || []),
        rims = touching.flatMap((p) => p.map((a, i) => [a, p[(i + 1) % p.length]])),
        sides = rims.length ? walls.filter(([c, d]) => !rims.some(([a, b]) => alongEdge(a, b, c, d, eps))) : walls;
      const held = (a, b) => sides.some(([c, d]) => alongEdge(a, b, c, d, eps));
      const under = [
        ...new Set([...flatUp.filter((u) => z - u.z > eps && z - u.z <= nearBed + eps).map((u) => u.p), ...touching]),
      ];
      const bare = group.flatMap((p) => restOf.get(p) || []);
      const measured = spans(group, held, under, bridgeMax, bare, line, null, line),
        span = measured?.span ?? null,
        groupArea = group.reduce((s, p) => s + Math.hypot(...areaNormal(p)) / 2, 0);
      if (span == null) found.midAir.push({ at, area: groupArea });
      else if (measured.reach > line + eps)
        found.ledges.push({ at, reach: measured.reach, where: measured.where, ends: measured.ends });
      else if (!(span < line - eps)) found.bridges.push({ at, span }); // (under half a line: on supports all but a rim, which the breakaway finding has said)
    }
    return found;
  });
}

// The flat undersides some finding here judges (on a breakaway support, near the bed, or a bridge, ledge or mid-air
// start): the sliced overhang leaves the layer just over each of them to that finding. A step of a slope narrower than
// a line is not among them: the slope it is part of is the sliced overhang's to judge.
// (a face held in part is judged whole: the part over the tops by the breakaway finding, the rest by the levels)
function judgedOf(ctx) {
  return [
    ...[...ctx.undersides.resting, ...ctx.undersides.onBed].map((d) => d.p),
    ...ctx.levels.flatMap((l) => l.judged),
  ];
}

// The parts printed, checked one by one (an assembly's parts are apart on purpose; the model whole when it is one):
// each with its pieces and tips (shape) and, sliced, its layers
function printsOf(ctx) {
  const { parts, polys, eps, layer, printer, gap, firstGap } = ctx;
  const list = parts && parts.length > 1 ? parts.filter((p) => p.role !== 'support').map((p) => p.triangles) : [polys];
  return list.map((tris) =>
    lazily(
      { tris },
      {
        shape: () => piecesAndTips(tris, eps, layer / 4),
        sliced: () =>
          islands(tris, {
            layer,
            overhang: printer.overhang,
            line: printer.line ?? LINE,
            firstGap,
            flats: ctx.judged,
            support_gap: gap,
          }),
      },
    ),
  );
}

// A point on a segment (in the plane), within tol
function onSegment(pt, a, b, tol) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = dx * dx + dy * dy;
  if (l < tol * tol) return Math.hypot(pt[0] - a[0], pt[1] - a[1]) <= tol;
  const t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / l;
  return t >= -tol && t <= 1 + tol && Math.hypot(pt[0] - a[0] - t * dx, pt[1] - a[1] - t * dy) <= tol;
}
// c–d lies on the line of a–b and overlaps it (an edge matched exactly, or by a part of it: a T-junction). Within a
// hairline: a sliver face along an underside's edge is left out of the faces, and the edge it leaves is bent off the
// wall's by up to that much (#393)
function alongEdge(a, b, c, d, eps) {
  const tol = Math.max(eps, HAIRLINE),
    dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = Math.hypot(dx, dy);
  if (l < eps) return false;
  if (
    Math.abs((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / l > tol ||
    Math.abs((d[0] - a[0]) * dy - (d[1] - a[1]) * dx) / l > tol
  )
    return false;
  const t0 = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / (l * l),
    t1 = ((d[0] - a[0]) * dx + (d[1] - a[1]) * dy) / (l * l);
  return Math.min(t0, t1) < 1 - eps && Math.max(t0, t1) > eps;
}
// Each underside on its own: the faces at a level joined where they touch, edge to edge or a corner on another's
// edge (a T-junction, which a boolean leaves plenty of). Two pockets' ceilings at one height are two bridges, each
// measured to its own held edges, not to the other's across the part. (Within a hairline: a sliver face between two
// faces is left out of the faces, and they still touch across it)
function regionsOf(group, eps) {
  const tol = Math.max(eps, HAIRLINE);
  const parent = group.map((_, i) => i),
    root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i]))),
    join = (i, j) => {
      parent[root(i)] = root(j);
    };
  const cell = 1,
    cellOf = (v) => `${Math.floor(v[0] / cell)},${Math.floor(v[1] / cell)}`,
    byCell = new Map();
  group.forEach((p, i) => {
    for (const v of p) {
      const k = cellOf(v);
      byCell.set(k, [...(byCell.get(k) || []), [v, i]]);
    }
  });
  group.forEach((p, i) =>
    p.forEach((a, k) => {
      // every corner of another face on this edge joins the two
      const b = p[(k + 1) % p.length],
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell) * 2 + 1,
        seen = new Set();
      for (let t = 0; t <= n; t++) {
        const q = [a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n],
          ci = Math.floor(q[0] / cell),
          cj = Math.floor(q[1] / cell);
        for (let di = -1; di <= 1; di++)
          for (let dj = -1; dj <= 1; dj++) {
            const key = `${ci + di},${cj + dj}`;
            if (seen.has(key)) continue;
            seen.add(key);
            for (const [v, j] of byCell.get(key) || []) if (j !== i && onSegment(v, a, b, tol)) join(i, j);
          }
      }
    }),
  );
  const out = new Map();
  group.forEach((p, i) => {
    const r = root(i);
    out.set(r, [...(out.get(r) || []), p]);
  });
  return [...out.values()];
}
// The top edges of walls that reach a level from below: an underside's edge lying along one is held up there. A wall
// is a face that reaches down past the level's half layer, or a face sloped no flatter than the printer builds (the
// overhang limit: steep) whose foot stands on one: a boolean cuts the top of a 45° roof beside a hole into slivers that
// dip less than half a layer, and the roof's edge along one is held all the same (a nut slot's roof, #393)
function wallEdgesAt(polys, z, tol, eps, steep) {
  const vkey = (v) => `${v[0]},${v[1]},${v[2]}`,
    low = (p) => Math.min(...p.map((v) => v[2])),
    reach = polys.filter((p) => low(p) < z - tol),
    feet = new Set(reach.flatMap((p) => p.filter((v) => v[2] < z - eps).map(vkey)));
  const slivers = polys.filter((p) => {
    if (low(p) >= z - eps || low(p) < z - tol) return false;
    const n = areaNormal(p),
      l = Math.hypot(...n);
    return l > 0 && Math.abs(n[2]) / l <= steep && p.some((v) => v[2] < z - eps && feet.has(vkey(v)));
  });
  return [...reach, ...slivers].flatMap((p) =>
    p.flatMap((a, i) => {
      const b = p[(i + 1) % p.length];
      return Math.abs(a[2] - z) <= tol && Math.abs(b[2] - z) <= tol ? [[a, b]] : [];
    }),
  );
}

// ---------- the checks, in the order they run ----------

// Fits the build volume: one number for a cube, or [x, y, z] for a printer that is not one (a 250 × 210 × 220 mm say)
function fitsBed({ printer, size }) {
  const bed = Array.isArray(printer.bed) ? printer.bed : [0, 1, 2].map(() => Number(printer.bed)),
    over = size.filter((s, k) => s > bed[k]),
    // (a part is checked as it lies, but a quarter turn on the bed changes nothing about how it prints: when that is
    // all it needs to fit, say so)
    fitsTurned = over.length > 0 && size[0] <= bed[1] && size[1] <= bed[0] && size[2] <= bed[2];
  return [
    finding(
      over.length ? 'fail' : 'pass',
      `${size.map(mm).join(' × ')} mm${over.length ? `: bigger than the ${Array.isArray(printer.bed) ? `${bed.map(mm).join(' × ')} mm build volume` : `${printer.bed} mm bed`}${fitsTurned ? ' as it lies; turned a quarter turn on the bed, it fits' : ''}` : ', fits the bed'}`,
      'print.bed',
      { size, bed: printer.bed, ...(fitsTurned && { turned: true }) },
    ),
  ];
}

// Faces the wrong way round: a closed solid's faces all point out, so the volume they enclose (signed, by the way
// their corners run) is positive. Negative, every face points in, and nothing after this reads right (the base faces
// up, the top faces down): say that, not what follows from it. A finding here ends the list (ends)
function insideOut({ polys, eps }) {
  let signed = 0;
  for (const p of polys)
    for (let i = 1; i < p.length - 1; i++) {
      const [a, b, c] = [p[0], p[i], p[i + 1]];
      signed +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
  if (!(signed < -eps)) return [];
  return [
    finding(
      'fail',
      `the faces point inwards (their corners run clockwise seen from outside): the solid is inside out. Reverse every face's corners, or the exporter's winding`,
      'print.inside-out',
      { volume: signed },
    ),
  ];
}
insideOut.ends = true;

// Flat on the bed: the lowest point is z = 0, and faces there point straight down
function sitsOnBed({ lo, eps, faces: { base } }) {
  const out = [];
  if (Math.abs(lo[2]) > eps)
    out.push(
      finding('fail', `lowest point is at z = ${mm(lo[2])} mm, not on the bed (z = 0)`, 'print.off-bed', { z: lo[2] }),
    );
  if (base <= 0) out.push(finding('fail', 'nothing sits flat on the bed', 'print.base', { area: base }));
  else if (Math.abs(lo[2]) <= eps)
    out.push(finding('pass', `${mm(base)} mm² flat on the bed`, 'print.base', { area: base })); // (off the bed, its flat underside isn't on it: the finding above says so)
  return out;
}

// Sloped faces past the overhang limit. Sliced (the printer gives its layer), the layers are what count and the facets
// are a note. (flat undersides are not sloped overhangs: the bridge, ledge and mid-air checks judge them, so the tick
// says only what it measured)
function slopedOverhang({ printer, eps, faces: { support, over, overBox } }) {
  const slicing = printer.layer != null;
  if (!(support > 0.5))
    return [
      finding(
        'pass',
        `no sloped overhangs past ${printer.overhang}°; flat undersides are checked on their own`,
        'print.overhang',
        {
          area: support,
          angle: printer.overhang,
        },
      ),
    ];
  const z = [overBox.lo[2], overBox.hi[2]];
  return [
    placed(
      finding(
        slicing ? 'info' : 'warn',
        slicing
          ? `${mm(support)} mm² of facets lean past ${printer.overhang}° (z ${mm(z[0])} to ${mm(z[1])} mm); sliced, the layers decide`
          : `${mm(support)} mm² overhangs past ${printer.overhang}° (z ${mm(z[0])} to ${mm(z[1])} mm): needs supports or another orientation`,
        'print.overhang',
        { area: support, angle: printer.overhang, z },
        overBox,
      ),
      placesOfFaces(over, eps),
    ),
  ];
}

// ---------- where an overhang is ----------
// An overhang is often many faces, or a little of many layers. What of it lies together is one place: { area, at, z },
// its area (mm²), a point on it near its middle (the middle itself can lie off it: a collar's is in its post) and its
// lowest and highest z. The places come the biggest first (#1188).

const PLACES = 3; // how many places a finding names; the rest it counts

/**
 * A finding of overhang with its places added, to its words, its values and its at; as it is where none are given.
 * @param {Finding} x @param {{ area: number, at: number[], z: number[] }[]} [places] the biggest first
 * @returns {Finding}
 */
function placed(x, places = []) {
  if (!places.length) return x;
  const shown = places.slice(0, PLACES),
    more = places.length - shown.length,
    where = ({ at, z }) =>
      `at (${mm(at[0])}, ${mm(at[1])}), z ${mm(z[0])}${mm(z[0]) === mm(z[1]) ? '' : ` to ${mm(z[1])}`}`;
  const text =
    places.length === 1
      ? `It is ${where(shown[0])}`
      : `The largest: ${shown.map((p) => `${mm(p.area)} mm² ${where(p)}`).join('; ')}${more ? `; and ${more} more` : ''}`;
  return { ...x, text: `${x.text}. ${text}`, values: { ...x.values, places: shown, more }, at: shown[0].at };
}

// Parts of an overhang ({ area, at, z: [lowest, highest] }) gathered into one place
function onePlace(parts) {
  const area = parts.reduce((sum, p) => sum + p.area, 0),
    middle = [0, 1, 2].map((k) => parts.reduce((sum, p) => sum + p.at[k] * p.area, 0) / area),
    off = (p) => Math.hypot(...sub(p.at, middle)),
    nearest = parts.reduce((a, b) => (off(b) < off(a) ? b : a));
  return {
    area,
    at: nearest.at,
    z: [parts.reduce((z, p) => Math.min(z, p.z[0]), Infinity), parts.reduce((z, p) => Math.max(z, p.z[1]), -Infinity)],
  };
}
const biggestFirst = (places) => places.sort((a, b) => b.area - a.area);

// The places some faces make: those that share corners, to within eps
function placesOfFaces(faces, eps) {
  const at = new Map(), // each corner → the group it is in
    up = [],
    root = (i) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
  const first = faces.map((p) => {
    const mine = up.push(up.length) - 1;
    for (const v of p) {
      const k = v.map((c) => Math.round(c / eps)).join(',');
      if (at.has(k)) up[root(at.get(k))] = root(mine);
      else at.set(k, mine);
    }
    return mine;
  });
  const groups = new Map();
  faces.forEach((p, n) => {
    const r = root(first[n]),
      heights = p.map((v) => v[2]),
      part = {
        area: Math.hypot(...areaNormal(p)) / 2,
        at: [0, 1, 2].map((k) => p.reduce((sum, v) => sum + v[k], 0) / p.length),
        z: [Math.min(...heights), Math.max(...heights)],
      };
    if (groups.has(r)) groups.get(r).push(part);
    else groups.set(r, [part]);
  });
  return biggestFirst([...groups.values()].map(onePlace));
}

// The places some points make, each of so much area (the pixels of the layers that lie out too far): filed in cubes,
// and the cubes that touch are one place. Nothing is done until a point is added, so a part that prints clean pays
// nothing
const CUBE = 2, // mm
  CUBES = 2 ** 17; // cubes a side, which their number is made from: far past any bed
function pointPlaces(area) {
  const filed = new Map(),
    numberOf = (i, j, k) => ((i + CUBES / 2) * CUBES + (j + CUBES / 2)) * CUBES + (k + CUBES / 2);
  return {
    add(x, y, z) {
      const ijk = [Math.floor(x / CUBE), Math.floor(y / CUBE), Math.floor(z / CUBE)],
        key = numberOf(ijk[0], ijk[1], ijk[2]),
        off = Math.hypot(x - (ijk[0] + 0.5) * CUBE, y - (ijk[1] + 0.5) * CUBE, z - (ijk[2] + 0.5) * CUBE),
        cube = filed.get(key);
      if (!cube) filed.set(key, { ijk, area, at: [x, y, z], off, z: [z, z] });
      else {
        cube.area += area;
        cube.z[1] = z; // (the layers come from the bed up)
        if (off < cube.off) [cube.off, cube.at] = [off, [x, y, z]];
      }
    },
    places() {
      const out = [];
      for (const [key, cube] of filed) {
        if (!filed.delete(key)) continue;
        const group = [cube];
        for (const { ijk } of group)
          for (let n = 0; n < 27; n++) {
            const next = numberOf(
                ijk[0] + (n % 3) - 1,
                ijk[1] + (Math.floor(n / 3) % 3) - 1,
                ijk[2] + Math.floor(n / 9) - 1,
              ),
              beside = filed.get(next);
            if (!beside) continue;
            filed.delete(next);
            group.push(beside);
          }
        out.push(onePlace(group));
      }
      return biggestFirst(out);
    },
  };
}

const RESTS = 0.5; // mm²: how much of an underside has to lie over a support for it to count, unless all of it does

// The gaps drawn, least and most, as words: "0.2 mm", "0.1 to 0.3 mm"
const gapWords = (/** @type {number[]} */ [least, most]) => {
  const [a, b] = [least, most].map((x) => Number(x.toFixed(3)));
  return a === b ? `${a} mm` : `${a} to ${b} mm`;
};
const spread = (/** @type {number[]} */ gaps) =>
  gaps.reduce(([a, b], g) => [Math.min(a, g), Math.max(b, g)], [Infinity, -Infinity]).map((g) => Number(g.toFixed(4)));

// What is said of undersides drawn too near a top to be snipped off it, of one kind (joinedOf): how much, how far
// apart, and where; null when there is too little of it to speak of
function joinedSum(joined) {
  const area = joined.reduce((s, x) => s + x.area, 0);
  if (!(area > RESTS || joined.some((x) => x.whole))) return null;
  const drawn = spread(joined.map((x) => x.gap)),
    box = joined.reduce((b, x) => grow(b, [x.box.lo, x.box.hi]), emptyBox());
  // (a gap under a slope is less than it reads straight up)
  const square = joined.some((x) => x.sloped) ? ', measured square to the slope' : '';
  return { area, drawn, box, square };
}

// Flat undersides on a breakaway support (one support gap above its top), whole or in part; and those drawn nearer to
// one than half that gap, which no printer can leave: they print joined to it (#1009)
function onBreakaway({ gap, undersides: { held, resting, heldArea }, joined }) {
  const out = [];
  if (heldArea > RESTS || held.some((d) => !d.close.length)) {
    const drawn = spread(resting.flatMap((d) => d.gaps));
    out.push(
      finding(
        'pass',
        `${mm(heldArea)} mm² rests on a breakaway support drawn ${gapWords(drawn)} under it (the printer's gap is ${mm(gap)} mm): snip it off after printing`,
        'print.breakaway',
        { area: heldArea, gap, drawn },
      ),
    );
  }
  const tooNear = joinedSum(joined.filter((x) => x.kind === 'support'));
  if (tooNear)
    out.push(
      finding(
        'warn',
        `${mm(tooNear.area)} mm² is drawn ${gapWords(tooNear.drawn)} over a support, closer than half the printer's ${mm(gap)} mm support gap (${gapWords([gap / 2, gap / 2])})${tooNear.square}: the two print joined. Join them into one solid if they should be one, or draw the support a full gap away to snip it off`,
        'print.breakaway',
        { area: tooNear.area, gap, drawn: tooNear.drawn },
        tooNear.box,
      ),
    );
  const onPart = joinedSum(joined.filter((x) => x.kind === 'parts'));
  if (onPart)
    out.push(
      finding(
        'info',
        `${mm(onPart.area)} mm² of one part is drawn ${gapWords(onPart.drawn)} over another, closer than half the printer's ${mm(gap)} mm support gap: the two print joined`,
        'print.breakaway',
        { area: onPart.area, gap, drawn: onPart.drawn },
        onPart.box,
      ),
    );
  return out;
}

// Flat undersides within a breakaway gap of the bed: laid down with the first layers
function nearTheBed({ nearBed, undersides: { onBed } }) {
  if (!onBed.length) return [];
  const area = onBed.reduce((s, d) => s + d.area, 0);
  return [
    finding(
      'pass',
      `${mm(area)} mm² lies within ${mm(nearBed)} mm of the bed: laid down with the first layers`,
      'print.bed-near',
      {
        area,
      },
    ),
  ];
}

// The flat undersides left, height by height: each bridge on its own, then what starts in mid-air and what hangs as
// a ledge said once per height, with how many and the worst (a smoothed surface has many small undersides at a height)
function bridgesAndLedges({ gap, bridgeMax, eps, levels }) {
  const out = [];
  for (const { z, bridges, midAir, ledges: hanging } of levels) {
    for (const { span, at } of bridges)
      out.push(
        span > bridgeMax + eps
          ? finding(
              'warn',
              `${mm(span)} mm bridge at z ${mm(z)}: wider than the ${bridgeMax} mm the printer can span, needs supports`,
              'print.bridge',
              { span, max: bridgeMax, z },
              at,
            )
          : finding('pass', `bridge ${mm(span)} mm at z ${mm(z)} (up to ${bridgeMax} mm)`, 'print.bridge', {
              span,
              max: bridgeMax,
              z,
            }),
      );
    if (midAir.length) {
      const biggest = midAir.reduce((m, x) => (x.area > m.area ? x : m)),
        total = midAir.reduce((s, x) => s + x.area, 0);
      out.push(
        finding(
          'warn',
          `${midAir.length === 1 ? 'an underside' : `${midAir.length} undersides (${mm(total)} mm²)`} at z ${mm(z)} start${midAir.length === 1 ? 's' : ''} in mid-air: needs support (or a built-in breakaway support one ${mm(gap)} mm layer below)`,
          'print.mid-air',
          { z, count: midAir.length, area: total },
          biggest.at,
        ),
      );
    }
    if (hanging.length) {
      const worst = hanging.reduce((m, x) => (x.reach > m.reach ? x : m)),
        held = worst.ends
          ? `held on the other sides only further apart than the ${bridgeMax} mm the printer can span`
          : 'held on one side only';
      out.push(
        finding(
          'warn',
          `${hanging.length === 1 ? 'a ledge' : `${hanging.length} ledges`} at z ${mm(z)} reach${hanging.length === 1 ? 'es' : ''} ${hanging.length === 1 ? '' : 'up to '}${mm(worst.reach)} mm out past what holds ${hanging.length === 1 ? 'it' : 'them'}, ${held}: ${hanging.length === 1 ? 'it droops' : 'they droop'}. Slant the underside in at 45° to the wall, or support it`,
          'print.ledge',
          { reach: worst.reach, z, count: hanging.length, where: worst.where },
          worst.at,
        ),
      );
    }
  }
  return out;
}

// Each part printed, through PART_CHECKS in order, one part after another
function partByPart(ctx) {
  return ctx.prints.flatMap((part) => PART_CHECKS.flatMap((run) => run(ctx, part)));
}

// Closed: every edge is matched by an edge running the other way. An edge that meets the middle of a longer edge
// (a T-junction, left by booleans) is still closed if the edges along the other side cover it exactly.
// A face turned inside out is matched along its edges by edges running the same way, not the other: said as that,
// not as holes (#407). Parts printed together are closed each on its own
function closed({ polys, parts, eps }) {
  const {
    gaps,
    tjunctions,
    hairlines,
    flipped: turned,
  } = parts && parts.length > 1
    ? parts
        .map((p) => seams(p.triangles, eps))
        .reduce(
          (s, x) => ({
            gaps: s.gaps + x.gaps,
            tjunctions: s.tjunctions + x.tjunctions,
            hairlines: s.hairlines + x.hairlines,
            flipped: s.flipped + x.flipped,
          }),
          { gaps: 0, tjunctions: 0, hairlines: 0, flipped: 0 },
        )
    : seams(polys, eps);
  if (gaps || turned)
    return [
      finding(
        'warn',
        [
          turned &&
            `${turned === 1 ? '1 face' : `${turned} faces`} turned inside out: ${turned === 1 ? 'its' : 'their'} corners run the wrong way round, so ${turned === 1 ? 'it points' : 'they point'} into the solid. Reverse ${turned === 1 ? 'its' : 'their'} corners, or export again`,
          gaps &&
            `${gaps === 1 ? '1 edge' : `${gaps} edges`} with nothing on the other side: ${gaps === 1 ? 'a hole' : 'holes'} in the surface (slicers may repair ${gaps === 1 ? 'it' : 'them'})`,
        ]
          .filter(Boolean)
          .join('; '),
        'print.closed',
        { gaps, flipped: turned },
      ),
    ];
  return [
    finding(
      'pass',
      `closed solid${tjunctions || hairlines ? ` (${[tjunctions && `${tjunctions} T-junction edges`, hairlines && `${hairlines} hairline seams under ${HAIRLINE} mm`].filter(Boolean).join(', ')}: watertight for printing)` : ''}`,
      'print.closed',
      { gaps, tjunctions, hairlines },
    ),
  ];
}

/**
 * The print checks, in the order check() runs them. Each takes the context (printContext) and returns its findings;
 * one whose `ends` is true stops the list when it finds anything (a solid inside out). Frozen: check() runs this list,
 * so a change to it would change check() for everything that imports printcheck.
 * @type {readonly (((ctx: PrintContext) => Finding[]) & { ends?: boolean })[]}
 */
export const PRINT_CHECKS = Object.freeze([
  fitsBed,
  insideOut,
  sitsOnBed,
  slopedOverhang,
  onBreakaway,
  nearTheBed,
  bridgesAndLedges,
  partByPart,
  closed,
]);

// ---------- part by part ----------

// The pieces of a part that are built-in breakaway supports: a piece whose very top is flat and holds up another piece of
// the part, one support gap over it, as the breakaway finding counted it (undersides.resting). The same report must not
// tell a designer to put a pad there and then call the pad a stray bit (#587). Only a piece's highest face counts: a
// part with a stray bit over some lower ledge of it is no support. So a support is always lower than what it holds, and
// the piece at the top of every such pile is left, however small it is beside its support. A piece nearer than half a
// support gap is none either: the two print joined, and nothing would snip them apart (nearBed lets a pad stand half a
// gap too low; this lets it stand half a gap too high). Nor is one that only grazes the underside. Nor is one most of
// whose top is bare and that is bigger than what is over it: a pad lies under what it holds, and a part with a stray
// bit drawn one gap over its highest face lies mostly beside it (#1044). (A thin pad wider than the foot on it, to
// hold to the bed, is smaller than the part.) Those are given apart, as `wide`: how much of each one's top is under
// what is over it.
function supportPieces({ eps, undersides: { resting } }, { pieces, facesIn }) {
  const supports = new Set(),
    wide = new Map();
  if (pieces.length < 2 || !resting.length) return { supports, wide };
  const key = cornersKey(eps),
    pieceOf = new Map(pieces.flatMap((piece) => facesIn.get(piece).map((p) => [key(p), piece])));
  const holds = new Map(), // how much each piece's top holds up, mm²
    over = new Map(); // and the pieces it holds
  for (const d of resting) {
    const above = pieceOf.get(key(d.p));
    if (!above) continue; // (another part's underside)
    const under = new Map(); // how much of this underside each piece holds, mm²
    for (const top of d.tops) {
      const below = pieceOf.get(key(top));
      if (!below || below === above || top.some((v) => v[2] < below.box.hi[2] - eps)) continue;
      if (d.close.some((c) => c.top === top)) continue;
      under.set(below, (under.get(below) ?? 0) + overlap(d.p, top));
    }
    for (const [below, area] of under) {
      holds.set(below, (holds.get(below) ?? 0) + area);
      over.set(below, (over.get(below) ?? new Set()).add(above));
      if (d.whole && area > hairOf(d.area)) supports.add(below);
    }
  }
  for (const [piece, area] of holds) if (area > RESTS) supports.add(piece);
  for (const piece of supports) {
    const share = holds.get(piece) / topArea(facesIn.get(piece), piece.box.hi[2] - eps),
      held = [...over.get(piece)].reduce((sum, x) => sum + x.volume, 0);
    if (share < UNDER_IT && piece.volume > held) {
      supports.delete(piece);
      wide.set(piece, share);
    }
  }
  return { supports, wide };
}

const UNDER_IT = 0.5; // how much of a support's top lies under what it holds, at the least

// How much of a piece's very top there is, mm²: its faces up from z, those that face up
const topArea = (faces, z) =>
  faces.reduce((sum, p) => (p.every((v) => v[2] >= z) ? sum + Math.max(0, areaNormal(p)[2]) / 2 : sum), 0);

// One piece: an assembly's parts are apart on purpose, so each part is held to it on its own. Its breakaway supports are
// apart on purpose too: they are left out, and counted
// Two pieces drawn nearer than half a support gap, one over the other, are neither loose nor a support: they print
// joined, which is said as that, once, and they count as one (#1009). Two that touch, face to face, count as one too, and
// nothing is said (#1108)
function onePiece(ctx, part) {
  const { shape } = part,
    { supports, wide } = supportPieces(ctx, shape),
    joins = ctx.joined.filter((x) => x.kind === 'pieces' && x.part === part),
    tooNear = joinedSum(joins),
    pieces = joinedUp(
      shape.pieces.filter((p) => !supports.has(p)),
      [...(tooNear ? joins : []), ...touchingPieces(ctx, part)],
    ),
    loose = pieces.slice(1),
    counted = supports.size ? { supports: supports.size } : {},
    besides = `${supports.size} breakaway support${supports.size === 1 ? '' : 's'}`;
  const near = tooNear
    ? [
        finding(
          'warn',
          `${new Set(joins.flatMap((x) => [x.above, x.below])).size} pieces are drawn ${gapWords(tooNear.drawn)} apart, one over the other, closer than half the printer's ${mm(ctx.gap)} mm support gap (${gapWords([ctx.gap / 2, ctx.gap / 2])})${tooNear.square}: they print joined. Join them into one solid if they should be one, or draw them a full gap apart for a support to snip off`,
          'print.pieces',
          {
            pieces: pieces.length,
            loose: loose.map((l) => l.volume),
            ...counted,
            area: tooNear.area,
            gap: ctx.gap,
            drawn: tooNear.drawn,
          },
          tooNear.box,
        ),
      ]
    : [];
  // (one drawn on purpose as a pad wider than what it holds can still be said to be a support)
  const pad = wide.size
    ? `. Only ${Math.max(1, Math.round(100 * Math.min(...wide.values())))}% of a piece's top lies under the one drawn a support gap over it, so it is taken for the part, not for a support to snip off. If it is a support, make it a part of its own with role: 'support'`
    : '';
  if (loose.length)
    return [
      ...near,
      finding(
        'warn',
        `${pieces.length} pieces${supports.size ? `, besides ${besides}` : ''}: ${loose.length} loose from the main one (${loose.length === 1 ? mm(loose[0].volume) : `${mm(Math.min(...loose.map((l) => l.volume)))} to ${mm(Math.max(...loose.map((l) => l.volume)))}`} mm³), which would print as stray bits or fall over${pad}`,
        'print.pieces',
        { pieces: pieces.length, loose: loose.map((l) => l.volume), ...counted },
        loose.reduce((b, l) => grow(grow(b, [l.box.lo]), [l.box.hi]), emptyBox()),
      ),
    ];
  if (near.length) return near;
  const text = supports.size ? `one piece, besides ${besides} to snip off after printing` : 'one piece';
  return pieces.length ? [finding('pass', text, 'print.pieces', { pieces: 1, ...counted })] : [];
}

// The pieces of a part that touch, face to face, over enough to hold them together: each two once
function touchingPieces(ctx, part) {
  const pairs = new Map();
  for (const x of ctx.joined)
    if (x.kind === 'touching' && x.part === part) {
      const of = pairs.get(x.above) ?? pairs.set(x.above, new Map()).get(x.above);
      of.has(x.below) ? of.get(x.below).push(x) : of.set(x.below, [x]);
    }
  return [...pairs.values()].flatMap((of) => [...of.values()].filter(joinedSum).map(([x]) => x));
}

// Pieces, those that print joined to one another taken as one ({ volume, box } together), the biggest first
function joinedUp(pieces, joins) {
  const groups = pieces.map((p) => ({ of: new Set([p]), volume: p.volume, box: p.box }));
  for (const { above, below } of joins) {
    const [a, b] = [above, below].map((p) => groups.findIndex((g) => g.of.has(p)));
    if (a < 0 || b < 0 || a === b) continue;
    const [first, [other]] = [groups[Math.min(a, b)], groups.splice(Math.max(a, b), 1)];
    for (const p of other.of) first.of.add(p);
    first.volume += other.volume;
    first.box = grow(grow(boxOf([[first.box.lo, first.box.hi]]), [other.box.lo]), [other.box.hi]);
  }
  return groups.sort((a, b) => b.volume - a.volume);
}

// Tips hanging down whose lowest point has nothing below to print on (but the bed, or another part printed with it)
function tipsInAir({ lo, eps, rests }, { shape: { tips } }) {
  const hanging = tips.filter((t) => t[2] - lo[2] > eps && !rests([t, t, t]));
  if (!hanging.length) return [finding('pass', 'nothing starts in mid-air', 'print.island', { points: [] })];
  return [
    finding(
      'warn',
      `${hanging.length === 1 ? 'a point starts' : `${hanging.length} points start`} in mid-air (z ${mm(Math.min(...hanging.map((t) => t[2])))}${hanging.length > 1 ? ` to ${mm(Math.max(...hanging.map((t) => t[2])))}` : ''} mm): the lowest points of tips hanging down, with nothing below to print on`,
      'print.island',
      { points: hanging },
      hanging.reduce((b, t) => grow(b, [t]), emptyBox()),
    ),
  ];
}

// And as the slicer sees it: every layer against the one below. slice: false leaves the layers out, the slow part (a
// page can check a part at once, then slice it off its own thread): said here, and the checks after it find nothing
function unsliced({ slice }) {
  return slice
    ? []
    : [
        finding(
          'info',
          'not sliced: the layers are checked on their own (islands, the first layer, layer overhang)',
          'print.unsliced',
        ),
      ];
}

// A big part whose first layer is cut up (bars, spokes, a skeleton) has far more edge to lift than a plain footprint
// of the same area. A small part (a gear) is allowed its small shapes.
function firstLayerSprawl({ slice }, part) {
  if (!slice) return [];
  const { lo, hi } = bounds(part.tris),
    across = Math.max(hi[0] - lo[0], hi[1] - lo[1]),
    { firstSprawl } = part.sliced;
  if (!(across > FIRST_LARGE && firstSprawl > FIRST_SPRAWL)) return [];
  return [
    finding(
      'warn',
      `the first layer's outline is ${mm(firstSprawl)} times a plain shape's of the same area, on a part ${mm(across)} mm across: edges are where a first layer lifts and curls. Make the footprint smaller and solid, and take material out above the first layer`,
      'print.first-layer.sprawl',
      { sprawl: firstSprawl },
    ),
  ];
}

// Two parts printed in place, too near on the first layer, which spreads `foot` each side as it is squashed on
function firstLayerApart({ slice, printer, firstGap }, part) {
  if (!slice) return [];
  const { fused } = part.sliced;
  const out = fused.map((x) =>
    finding(
      'warn',
      `on the first layer, two parts are about ${mm(x.gap)} mm apart at (${mm(x.at[0])}, ${mm(x.at[1])}): the first layer spreads ${printer.foot} mm each side as it is squashed on, so under ${mm(firstGap)} mm they print as one. Keep them ${mm(firstGap)} mm apart on the bed, or lift one off it`,
      'print.first-layer',
      { gap: x.gap, need: firstGap },
      { lo: [x.at[0] - 1, x.at[1] - 1, 0], hi: [x.at[0] + 1, x.at[1] + 1, printer.layer ?? 0.2] },
    ),
  );
  if (firstGap && !fused.length)
    out.push(
      finding(
        'pass',
        `on the first layer, nothing printed in place stands within ${mm(firstGap)} mm of another part (the first layer spreads ${printer.foot} mm each side)`,
        'print.first-layer',
        { need: firstGap },
      ),
    );
  return out;
}

// Overhang as the printer meets it: layers lying out past the one below, but for the pixels right over a flat
// underside judged above (judged: each layer leaves out only what lies over one of them, so bridges in one place hide
// nothing elsewhere). The face-by-face measure (slopedOverhang) counts the surface's facets, which on a smoothed,
// cell-built part are steeper than its layers are.
function slicedOverhang({ slice, printer, faces: { support } }, part) {
  if (!slice) return [];
  const { overhang: area, overhangs } = part.sliced,
    layer = printer.layer ?? 0.2;
  if (!(area > 2))
    return [
      finding(
        'pass',
        `every layer lies within ${printer.overhang}° and a line of the one below (sliced at ${layer} mm; flat undersides are checked on their own)`,
        'print.overhang.sliced',
        { area, facets: support },
      ),
    ];
  return [
    placed(
      finding(
        'warn',
        `${mm(area)} mm² of layers lie out past what the layer below holds at ${printer.overhang}° and a line (sliced at ${layer} mm): needs supports or another orientation`,
        'print.overhang.sliced',
        { area, facets: support },
      ),
      overhangs,
    ),
  ];
}

// Islands when sliced: a layer's region with nothing under it. Parts printed together are sliced one by one, so a
// support that is a part of its own (or another part under this one) is not among a part's layers to hold it up. A
// region the slices call an island is none when it starts on an underside the breakaway finding counts as resting on
// a top (undersides.resting), over that top: the same report must not pass a support and warn of an island on it (#407)
function slicedIslands(ctx, part) {
  if (!ctx.slice) return [];
  const { eps, layer, undersides } = ctx,
    sliced = part.sliced;
  const restsOnTop = (isl) =>
    undersides.resting.some(
      (d) =>
        isl.z - d.z > -eps &&
        isl.z - d.z <= layer + eps &&
        isl.cells.some((c) => isOver(c, d.p) && d.tops.some((u) => isOver(c, u))),
    );
  const isl = sliced.islands.filter((x) => !restsOnTop(x)),
    // (the work the slicing did: layers cut, and how many of them were measured, the rest being drawn the same as the
    // one below; a test counts these rather than timing the check)
    work = { layers: sliced.layers, measured: sliced.measured };
  if (!isl.length)
    return [
      finding('pass', `no islands in ${sliced.layers} layers of ${ctx.printer.layer ?? 0.2} mm`, 'print.islands', {
        islands: [],
        ...work,
      }),
    ];
  return [
    finding(
      'warn',
      `${isl.length === 1 ? 'an island' : `${isl.length} islands`} when sliced: ${isl.length === 1 ? `${mm(isl[0].area)} mm² at z ${mm(isl[0].z)}` : `${mm(Math.min(...isl.map((x) => x.area)))} to ${mm(Math.max(...isl.map((x) => x.area)))} mm², z ${mm(Math.min(...isl.map((x) => x.z)))} to ${mm(Math.max(...isl.map((x) => x.z)))}`}: a layer's region with nothing under it within the overhang reach, which the printer lays on air`,
      'print.islands',
      { islands: isl, ...work },
      isl.reduce((b, x) => grow(b, [x.at]), emptyBox()),
    ),
  ];
}

/**
 * The checks partByPart runs on each part printed, in order. Each takes the context and the part (one of
 * PrintContext's prints) and returns its findings.
 * @type {readonly ((ctx: PrintContext, part: { tris: Face[], shape: object, sliced: object }) => Finding[])[]}
 */
export const PART_CHECKS = Object.freeze([
  onePiece,
  tipsInAir,
  unsliced,
  firstLayerSprawl,
  firstLayerApart,
  slicedOverhang,
  slicedIslands,
]);

/**
 * The last step of check(), after every check has run: no tick for a measure another finding contradicts. "No
 * overhangs" above a ledge that droops, or an underside that starts in mid-air, reads as a pass to someone scanning
 * for crosses: those ticks become notes. (And the faces' "no sloped overhangs" beside layers that lie out past the
 * limit: a staircase of treads each narrower than a line has no sloped face, yet leans as a slope does.)
 * @param {Finding[]} found every finding, in order
 * @returns {Finding[]} the same, those ticks made notes (new objects; the findings given are left as they are)
 */
export function notedTicks(found) {
  const needs = found.some((x) => x.level !== 'pass' && x.level !== 'info' && SUPPORT_NEEDED.has(x.code)),
    leans = found.some((x) => x.code === 'print.overhang.sliced' && x.level === 'warn');
  if (!needs && !leans) return found;
  return found.map((x) =>
    x.level === 'pass' && (x.code === 'print.overhang' || (needs && x.code === 'print.overhang.sliced'))
      ? {
          ...x,
          level: 'info',
          text: `${x.text.replace(/;? ?flat undersides are checked on their own/, '')}, but another finding here says part of it needs support`,
        }
      : x,
  );
}
// The faces turned inside out, by their place in polys: part by part when parts print together (their shared faces
// meet back to back, as no one solid's do)
function turnedIn(polys, parts, eps) {
  if (!(parts && parts.length > 1)) return flipped(polys, eps);
  const key = (p) => p.map((v) => v.join(',')).join('|'),
    bad = new Set();
  for (const part of parts) for (const i of flipped(part.triangles, eps)) bad.add(key(part.triangles[i]));
  const out = new Set();
  if (bad.size) polys.forEach((p, i) => bad.has(key(p)) && out.add(i));
  return out;
}

// A face's box seen from above: [x0, y0, x1, y1]
function xyBox(p) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const v of p) {
    if (v[0] < x0) x0 = v[0];
    if (v[0] > x1) x1 = v[0];
    if (v[1] < y0) y0 = v[1];
    if (v[1] > y1) y1 = v[1];
  }
  return [x0, y0, x1, y1];
}
const apart = (a, b) => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]; // two such boxes share no area

// The area of an outline seen from above (z left out), in mm²
function flatArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const v = poly[i],
      w = poly[(i + 1) % poly.length];
    a += v[0] * w[1] - w[0] * v[1];
  }
  return Math.abs(a) / 2;
}

// Whether a point lies over a convex face, seen from above (on its edge counts)
function isOver(pt, p) {
  let sign = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length],
      c = (b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]);
    if (Math.abs(c) < 1e-9) continue;
    if (sign && Math.sign(c) !== sign) return false;
    sign = Math.sign(c);
  }
  return true;
}

// A convex outline cut along the line through a and b, seen from above: [the part to the line's left (to its right
// when side is -1), the part on the other side], each with its corners in the outline's own order, at their heights
function cutBy(poly, a, b, side) {
  const at = (v) => side * ((b[0] - a[0]) * (v[1] - a[1]) - (b[1] - a[1]) * (v[0] - a[0])),
    inner = [],
    outer = [];
  poly.forEach((v, k) => {
    const w = poly[(k + 1) % poly.length],
      sv = at(v),
      sw = at(w);
    (sv >= 0 ? inner : outer).push(v);
    if (sv >= 0 !== sw >= 0) {
      const t = sv / (sv - sw),
        x = [v[0] + t * (w[0] - v[0]), v[1] + t * (w[1] - v[1]), v[2]];
      inner.push(x);
      outer.push(x);
    }
  });
  return [inner, outer];
}

// What two convex faces share, seen from above: the first clipped to the second, edge by edge
function overlapping(p, q) {
  const side = Math.sign(areaNormal(q)[2]);
  let rest = side ? p : [];
  for (let i = 0; i < q.length && rest.length; i++) rest = cutBy(rest, q[i], q[(i + 1) % q.length], side)[0];
  return rest;
}
// and its area, in mm²
const overlap = (p, q) => flatArea(overlapping(p, q));

const SPECK = 1e-6, // mm²: less of a face than this is none of it
  CUTS = 2e6; // how many times a check may hold a piece of an underside against a top: past it, undersides stay whole
// What is left of a convex face outside every one of some convex tops, seen from above: convex pieces, at the face's
// own height. Each top in turn cuts every piece it lies over: what is outside the top's first edge is one piece, what
// is inside that and outside its second another, and so on round; what is inside them all is over the top, and
// dropped. null when the work left (budget.left, counted down a piece against a top at a time) runs out: a roof on
// a thousand posts is in thousands of pieces, and a part of many such faces would take minutes; the caller then takes
// the face whole.
function outside(p, tops, budget) {
  let pieces = [p];
  for (const q of tops) {
    const side = Math.sign(areaNormal(q)[2]),
      box = xyBox(q),
      next = [];
    if (!side) continue;
    budget.left -= pieces.length;
    if (budget.left < 0) return null;
    for (const piece of pieces) {
      let rest = apart(xyBox(piece), box) ? [] : piece;
      const cut = [];
      for (let i = 0; i < q.length && rest.length; i++) {
        const [inner, outer] = cutBy(rest, q[i], q[(i + 1) % q.length], side);
        if (flatArea(outer) > SPECK) cut.push(outer);
        rest = inner;
      }
      // (a top that misses the piece, or only touches it, leaves it whole)
      if (flatArea(rest) > SPECK) next.push(...cut);
      else next.push(piece);
    }
    pieces = next;
  }
  return pieces;
}

// (whole, but for a hairline: a thousandth of the face, or of a square millimetre)
const hairOf = (area) => Math.max(1e-3, 1e-3 * area);

// Each flat underside against the flat tops a support gap below it (no more than `near` mm), or touching it, as another
// solid drawn up against it does (#1108), seen from above. Sets on
// each: covered, the area of it that lies over a top (mm²); tops, those tops' faces; close, those nearer than `half`
// a gap, each { top, area, gap, touches }; joined, how much of what is covered lies over those; gaps, how far off the others
// are; whole, whether all of it is over a top (but for a hairline); and, where it is held in part, rest: what is left
// of it outside every top, as convex pieces, for the bridge and ledge checks to measure. The tops' shares of it are summed first, which is right while they lie
// side by side, as one solid's faces do. Where the sum leaves some of it bare, or comes to more than all of it (tops
// lying over each other, as two solids not joined into one have, would be counted twice over), the underside is cut by
// each top in turn instead, and what is left is measured. That work is counted, the cutting and then the measuring of
// each piece to every top at its height, and past CUTS an underside is left uncut: its covered area is then the sum,
// no more than all of it, and it is never taken for held whole on a sum that came to more.
function rested(downs, ups, near, eps, half) {
  if (!downs.length) return;
  const budget = { left: CUTS };
  for (const u of ups) u.box = xyBox(u.p);
  for (const d of downs) {
    const box = xyBox(d.p),
      hair = hairOf(d.area),
      tops = [];
    d.close = [];
    d.gaps = [];
    d.joined = 0;
    let sum = 0,
      level = 0; // the tops at its height, over it or not
    for (const u of ups) {
      const dz = d.z - u.z;
      if (dz < -eps || dz > near + eps) continue;
      level++;
      if (apart(box, u.box)) continue;
      const a = overlap(d.p, u.p);
      if (a > SPECK) {
        sum += a;
        tops.push(u.p);
        if (dz < half - eps) d.close.push({ top: u.p, area: a, gap: Math.max(0, dz), touches: dz <= eps });
        else d.gaps.push(dz);
      }
    }
    d.tops = tops;
    d.covered = Math.min(sum, d.area);
    d.whole = tops.length > 0 && Math.abs(d.area - sum) <= hair;
    if (!tops.length || d.whole) continue;
    // (too much to follow: the face goes on whole, measured to the tops as it is. Each top over it leaves a few
    // pieces, so what the measuring will come to is known, near enough, before any cutting is done)
    if (3 * tops.length * level > budget.left) continue;
    const rest = outside(d.p, tops, budget);
    if (rest) budget.left -= rest.length * level;
    if (!rest || budget.left < 0) continue;
    d.rest = rest;
    d.covered = Math.max(0, d.area - rest.reduce((s, x) => s + flatArea(x), 0));
    d.whole = d.area - d.covered <= hair;
  }
  for (const d of downs) {
    const sum = d.close.reduce((s, c) => s + c.area, 0),
      tops = d.close.map((c) => c.top);
    // (cut by those alone, as above, where there are several: they may lie over each other)
    const bare = tops.length > 1 ? outside(d.p, tops, budget) : null;
    d.joined = Math.min(d.covered, bare ? Math.max(0, d.area - bare.reduce((s, x) => s + flatArea(x), 0)) : sum);
  }
}

// The findings that say part of a print hangs on nothing: an overhang tick beside one of them is no tick
const SUPPORT_NEEDED = new Set(['print.ledge', 'print.mid-air', 'print.bridge', 'print.islands', 'print.island']);

// The widest circle that fits in a flat region made of faces, measured to the outline edges that are held up
// (held(a, b) -> true), or to the tops of breakaway supports one layer below (under: faces): its diameter in mm, the
// gap a bridge has to span. null if nothing holds it up.
// Sampled: points spread over each face, each measured to the held edges of the region's outline and to the supports.
// A point that no straight line crosses from one support to another, within `bridge` mm, is on a ledge, not a bridge:
// `ledges(polys, held, under)` gives how far the longest reaches. The edge of a hole in it that nothing
// holds is a ledge too, unless the underside taken whole, the hole filled in, is a bridge within `bridge` mm.
/**
 * The widest circle that fits in an underside, measured to its held-up edges (the bridge it makes).
 * @param {Face[]} polys the underside's faces
 * @param {(a: Point, b: Point) => boolean} [held] whether an edge, from a to b, is held up (every edge, when not given)
 * @param {Face[]} [under] the tops of breakaway supports one layer below
 * @param {number} [bridge] the longest bridge the printer spans, mm (5): an underside with a hole in it that is no wider, hole and all, is a bridge
 * @param {number} [line] the print line's width, mm (0.42): a gap in the underside narrower than it is a crack the slicer closes over, not a hole
 * @returns {number | null} mm, null if nothing holds it up
 */
export function widest(polys, held = () => true, under = [], bridge = 5, line = LINE) {
  return spans(polys, held, under, bridge, [], 0, { enough: Infinity }, line)?.span ?? null;
}

// How close to the truth widest() reads, and check() reads an underside's width to tell a ledge from a step no wider
// than a print line (#856): mm across
const WIDEST_TOLERANCE = 0.008;
// (how many pieces of faces finer() may measure for one underside before it settles for what it has found: a gear's
// ring of a ledge takes a few thousand)
const FINER_BUDGET = 200000;

// The widest circle in faces read closer than the points spread over them do (#856). Those points are a few to a side
// of each triangle, so the circle's middle can fall between them, up to a sixth of a side away, and on a long thin
// triangle that is most of a half-millimetre ledge's width: it read 0.417 mm, under a print line, and was left out. A
// point's distance to the nearest support changes by no more than the point moves, so no point of a triangle is
// further from one than its middle is, plus the middle's distance to its furthest corner. Each triangle is measured at
// its middle, and halved where that bound leaves room for a wider circle than the best found, until none does to
// within WIDEST_TOLERANCE, or the best is `enough` (half the diameters throughout: best is a radius). Returns the best.
function finer(polys, best, farFrom, onTop, { enough = Infinity }) {
  const tol = WIDEST_TOLERANCE / 2,
    goal = enough / 2;
  /** @type {number[][][]} */
  const cells = [];
  for (const p of polys) for (let i = 1; i < p.length - 1; i++) cells.push([p[0], p[i], p[i + 1]]);
  let left = FINER_BUDGET;
  while (cells.length && best < goal && left-- > 0) {
    const [a, b, c] = /** @type {number[][]} */ (cells.pop()),
      g = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3],
      reach = Math.max(...[a, b, c].map((v) => Math.hypot(v[0] - g[0], v[1] - g[1]))),
      d = farFrom(g),
      over = onTop(g);
    if (d > best && !over) best = d;
    // (no room here for a circle wider than the best by more than the tolerance; or the whole piece is over one
    // support's top: its middle is, and no edge of a top comes within reach of it)
    if (d + reach <= best + tol || reach <= tol / 2 || (over && d >= reach)) continue;
    // (halved across its longest side: the halves of a long thin triangle grow less thin, and the bound tighter)
    const [p, q, r] = [
        [a, b, c],
        [b, c, a],
        [c, a, b],
      ].reduce((x, y) =>
        Math.hypot(y[1][0] - y[0][0], y[1][1] - y[0][1]) > Math.hypot(x[1][0] - x[0][0], x[1][1] - x[0][1]) ? y : x,
      ),
      m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    cells.push([p, m, r], [m, q, r]);
  }
  return best;
}
/**
 * How far an underside reaches out past its last support, where no straight line within `bridge` mm runs from one
 * support to another across it (a ledge in the air; the corner of two walls, as near to both, is held by them while
 * the free edge across it is no longer than `bridge`): mm, 0 if it is held on both sides everywhere (a bridge, one too
 * wide for the printer among them: widest() says how wide), null if nothing holds it. However many pieces the held
 * edges are drawn in, it reads the same.
 * @param {Face[]} polys the underside's faces
 * @param {(a: Point, b: Point) => boolean} [held] whether an edge, from a to b, is held up (every edge, when not given)
 * @param {Face[]} [under] the tops of breakaway supports one layer below
 * @param {number} [bridge] the longest bridge the printer spans, mm (5): an underside with a hole in it that is no wider, hole and all, is a bridge
 * @param {number} [line] the print line's width, mm (0.42): a gap in the underside narrower than it is a crack the slicer closes over, not a hole
 * @returns {number | null} mm
 */
export function ledges(polys, held = () => true, under = [], bridge = 5, line = LINE) {
  return spans(polys, held, under, bridge, [], 0, null, line)?.reach ?? null;
}

// bare (check()'s own): for the faces among polys that lie in part over the tops, what is left of them outside the
// tops, as convex pieces. Each is measured at points of its own as well, spaced to its size, since the six steps
// across a big face can straddle a gap between two supports and never land in it. least: a ledge reaching no further
// than this is of no interest to the caller (check() reports one past a print line), so it is not looked for.
// fit ({ enough }, optional): the widest circle read to within WIDEST_TOLERANCE of the truth (finer, above), or until
// it is found to be at least `enough` mm across; without it, the points spread over the faces are all it is read at.
// line: the print line's width, which tells a hole in the underside from a crack (freeEdges).
function spans(polys, held, under, bridge = 5, bare = [], least = 0, fit = null, line = LINE) {
  const key = (v) => `${v[0].toFixed(3)},${v[1].toFixed(3)}`,
    count = new Map(),
    edges = [];
  for (const p of polys)
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length],
        k = [key(a), key(b)].sort().join('|');
      count.set(k, (count.get(k) || 0) + 1);
      edges.push([k, a, b]);
    });
  const outline = edges
    .filter(([k]) => count.get(k) === 1)
    .map(([, a, b]) => [a, b])
    .filter(([a, b]) => held(a, b));
  const tops = under.flatMap((p) => p.map((a, i) => [a, p[(i + 1) % p.length]]));
  if (!outline.length && !tops.length) return null;
  // (each top's box first: an underside held in part is measured at many points, each asked of every top)
  const boxes = under.map(xyBox),
    onTop = (pt) =>
      under.some((p, k) => {
        const b = boxes[k];
        return pt[0] >= b[0] - 1e-6 && pt[0] <= b[2] + 1e-6 && pt[1] >= b[1] - 1e-6 && pt[1] <= b[3] + 1e-6
          ? isOver(pt, p)
          : false;
      });
  const nearest = (pt, [a, b]) => {
    // the segment's closest point to pt, and how far
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = dx * dx + dy * dy,
      t = l ? Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / l)) : 0,
      c = [a[0] + t * dx, a[1] + t * dy];
    return { c, d: Math.hypot(pt[0] - c[0], pt[1] - c[1]) };
  };
  const supports = [...outline, ...tops];
  // (how far only, the same sum as nearest's: every point is measured to every support, so nothing is made for it)
  const farFrom = (pt) => {
    let closest = Infinity;
    for (const [a, b] of supports) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = dx * dx + dy * dy,
        t = l ? Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / l)) : 0,
        d = Math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy));
      if (d < closest) closest = d;
    }
    return closest;
  };
  // (each support given half a line more at both its ends: a line whose middle lands on a wall's end is held by it)
  const ends = supports.map(([a, b]) => reachedOut(a, b, line / 2));
  const free = freeEdges(polys, edges, count, held, line);
  // Whether a point, `first` from the nearest support, lies on an edge that nothing holds and that is too long to bridge
  // from end to end, its pieces taken together. An edge longer than that by less than a print line is let pass within
  // two lines of a support: so end the sides of a strap to a round post, which curves away from them. (The holes' edges
  // are left out: they are judged below.) The edges are joined the first time this is asked.
  /** @type {{ ends: [number[], number[]], long: number }[] | undefined} */
  let tooLong;
  const alongFree = (pt, first) => {
    tooLong ??= runsOf(free.filter((e) => !e.across)).flatMap((run) => {
      const long = run.reduce((sum, e) => sum + e.len, 0);
      return long > bridge + 1e-3 ? run.map((e) => ({ ends: [e.a, e.b], long })) : [];
    });
    return tooLong.some((e) => (first > 2 * line || e.long > bridge + line) && nearest(pt, e.ends).d < 1e-6);
  };
  let best = 0,
    reach = 0,
    where = null,
    far = 0,
    farAt = null;
  const measure = (pt) => {
    if (onTop(pt)) return; // right over a support
    const first = farFrom(pt);
    best = Math.max(best, first);
    // Held on both sides of it, or on one side only? A line of plastic is held where it runs from one support to
    // another, so a point is part of a bridge when a straight line through it meets a support on each side (heldAcross).
    // Where none does it hangs out past the last of them, a ledge reaching `first`; so it does where the only lines
    // are longer than the printer can bridge (far: a long shallow lip held at its two ends), or where it lies on a free
    // edge longer than that across the corner of two walls (alongFree), unless the whole underside is too wide a
    // bridge, which the span says: so it does where an edge no line crosses, as the sides of a strap from a wall to a
    // round post, hangs no more than a print line further out than the rest. All are read from where the supports and
    // the free edges are, never from how many pieces they are drawn in (#1011). (Only a point further out than the
    // longest ledge so far can be the next longest: the lines are looked for from those alone)
    if (first <= 1e-9 || first <= least) return;
    if (first <= reach && !(2 * first > bridge && first > far && first > reach - line)) return;
    const lines = heldAcross(pt, ends, first, bridge + 1e-3);
    if (lines === 'no' && first > reach) [reach, where] = [first, pt];
    if (first > far && (lines === 'too far' || (lines === 'corner' && alongFree(pt, first))))
      [far, farAt] = [first, pt];
  };
  // Points spread over a face, n steps along each side of each of its triangles
  const across = (p, steps) => {
    for (let i = 1; i < p.length - 1; i++) {
      const [a, b, c] = [p[0], p[i], p[i + 1]],
        n = steps(a, b, c);
      for (let u = 0; u <= n; u++)
        for (let v = 0; u + v <= n; v++) {
          const w = n - u - v;
          measure([0, 1].map((k) => (a[k] * u + b[k] * v + c[k] * w) / n));
        }
    }
  };
  const N = 6;
  for (const p of polys) across(p, () => N);
  // (a bare piece: a step a millimetre or so, no more than a face's six; and its middle, which a small piece's corners miss)
  const side = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (const p of bare) {
    across(p, (a, b, c) => Math.min(N, Math.max(1, Math.ceil(Math.max(side(a, b), side(b, c), side(c, a))))));
    measure([0, 1].map((k) => p.reduce((sum, v) => sum + v[k], 0) / p.length));
  }
  if (fit) best = finer(polys, best, farFrom, onTop, fit);
  // A hole in the underside whose edge nothing holds (a counterbore opening on the bed: the ring round the screw's hole
  // is held at its outside only). From a point on that edge the held edges lie all round, so it passes the test above
  // as a bridge, measured across the hole; but no line is laid across a hole. Taken whole, hole and all, the seat is
  // either a bridge (a nut slot's roof with the screw's hole up through it: lines run wall to wall across it, past the
  // hole), measured by its own width, or it is not, and then the line round the hole hangs out from the nearest
  // support: a ledge reaching as far (as wide as the ring, round a counterbore).
  const holes = free.filter((e) => e.across);
  let round = 0;
  if (holes.length) {
    const reachOf = (pt) => (onTop(pt) ? 0 : Math.min(...supports.map((s) => nearest(pt, s).d)));
    // The widest circle in the seat with its holes filled in: measured at the middle of the hole straight across from
    // each edge, and half-way to it (each edge on its own, so a hole whose outline a boolean left in pieces is still
    // measured across its middle)
    let whole = best;
    for (const { m, across } of holes)
      whole = Math.max(whole, reachOf(across), reachOf([(m[0] + across[0]) / 2, (m[1] + across[1]) / 2]));
    if (2 * whole <= bridge + 1e-3) best = whole;
    else
      for (const { a, b } of holes) {
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5));
        for (let t = 0; t <= n; t++) {
          const pt = [a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n],
            d = reachOf(pt);
          if (d > round) round = d;
          if (d > reach) [reach, where] = [d, pt];
        }
      }
  }
  if (2 * best > bridge + 1e-3)
    return far > Math.max(reach - line, round + 0.01)
      ? { span: 2 * best, reach: 0, where: null, ends: false }
      : { span: 2 * best, reach, where, ends: false };
  // (no further by a hair is the same ledge, held on one side: the line round a hole, above)
  return far > reach + 0.01
    ? { span: 2 * best, reach: far, where: farAt, ends: true }
    : { span: 2 * best, reach, where, ends: false };
}

// A segment given `more` mm at both its ends, seen from above: [x0, y0, x1, y1]
function reachedOut(a, b, more) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    k = more / (Math.hypot(dx, dy) || 1);
  return [a[0] - k * dx, a[1] - k * dy, b[0] + k * dx, b[1] + k * dy];
}

const TURN = 2 * Math.PI,
  WAYS = 64; // the parts the round of directions is cut into, so that a ray is tried against the few segments its way
const wayOf = (angle) => Math.floor((((angle / TURN) % 1) + 1) * WAYS) % WAYS;

// Whether a straight line through a point meets a support on each side of it, `most` mm or less from the one to the
// other: 'yes', 'corner' (only longer lines do, but it is in the corner of two walls, no further from the two together
// than that), 'too far' (only longer lines do) or 'no'. segments: the supports, [x0, y0, x1, y1]; first: how far the
// nearest of them is.
function heldAcross(pt, segments, first, most) {
  // (first the line straight through from the nearest support, which settles most points of a bridge)
  const seen = segments.map(([x0, y0, x1, y1]) => [x0 - pt[0], y0 - pt[1], x1 - pt[0], y1 - pt[1]]),
    away = seen.map(nearestOf),
    nearest = footOf(seen[away.reduce((m, d, i) => (d < away[m] ? i : m), 0)]),
    straight = rayTo(seen, -nearest[0], -nearest[1]);
  if (first + straight <= most) return 'yes';
  // (a point further than half of `most` from everything is on no line short enough)
  if (
    2 * first <= most &&
    shortLine(
      seen.filter((_, i) => away[i] <= most - first),
      most,
    )
  )
    return 'yes';
  if (!(straight < Infinity || onBothSides(seen))) return 'no';
  // (in the corner of two walls the lines across it run long, and it is held by both all the same, unless it is on a
  // free edge too long to bridge: by the nearest, and by what lies square to that or beyond, as near)
  return seen.some((s) => first + awayFrom(nearest, s) <= most) ? 'corner' : 'too far';
}

// How far a segment is from the origin, of what of it lies on the side away from a point (or square to it): mm,
// Infinity if none of it does
function awayFrom(/** @type {number[]} */ [nx, ny], /** @type {number[]} */ [x0, y0, x1, y1]) {
  const [a, b] = [x0 * nx + y0 * ny, x1 * nx + y1 * ny],
    most = 1e-6 * (nx * nx + ny * ny);
  if (Math.min(a, b) > most) return Infinity;
  const cut = (most - a) / (b - a), // (where it passes from the one side to the other)
    at = [x0 + cut * (x1 - x0), y0 + cut * (y1 - y0)];
  return nearestOf([...(a > most ? at : [x0, y0]), ...(b > most ? at : [x1, y1])]);
}

// The point of a segment nearest to the origin
function footOf(/** @type {number[]} */ [x0, y0, x1, y1]) {
  const dx = x1 - x0,
    dy = y1 - y0,
    l = dx * dx + dy * dy,
    t = l ? Math.max(0, Math.min(1, -(x0 * dx + y0 * dy) / l)) : 0;
  return [x0 + t * dx, y0 + t * dy];
}

const nearestOf = (/** @type {number[]} */ s) => Math.hypot(...footOf(s));

// How far a ray from the origin runs before it meets one of some segments: mm, Infinity if it meets none
function rayTo(segments, x, y) {
  const l = Math.hypot(x, y);
  let least = Infinity;
  for (const [x0, y0, x1, y1] of segments) {
    const ex = x1 - x0,
      ey = y1 - y0,
      den = (x * ey - y * ex) / l;
    if (Math.abs(den) < 1e-12) continue;
    const t = (x0 * ey - y0 * ex) / den,
      u = (x0 * y - y0 * x) / l / den;
    if (t > 0 && t < least && u >= -1e-9 && u <= 1 + 1e-9) least = t;
  }
  return least;
}

// The directions a segment is seen in from the origin: where they start, and how far round they go (under half a turn)
function seenIn([x0, y0, x1, y1]) {
  const turn = Math.atan2(x0 * y1 - y0 * x1, x0 * x1 + y0 * y1);
  return turn < 0 ? [Math.atan2(y1, x1), -turn] : [Math.atan2(y0, x0), turn];
}

// Whether any two of some segments lie on opposite sides of the origin, on a straight line through it
function onBothSides(segments) {
  // (the directions seen, joined into runs round the circle, against the same turned half round)
  const seen = segments
    .map(seenIn)
    .map(([from, turn]) => [((from % TURN) + TURN) % TURN, turn])
    .sort((a, b) => a[0] - b[0]);
  const runs = [];
  for (const [from, turn] of seen) {
    const last = runs.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], from + turn);
    else runs.push([from, from + turn]);
  }
  return runs.some(([a, b]) =>
    runs.some(([c, d]) => [-TURN, 0, TURN].some((k) => a <= d + Math.PI + k && b >= c + Math.PI + k)),
  );
}

// Whether a line through the origin runs from one of some segments to another, `most` mm or less between them. Between
// one end of a segment and the next, seen from the origin, the first segment met each way is the same one all along:
// so the shortest line is looked for in each such stretch of directions in turn.
function shortLine(segments, most) {
  if (segments.length < 2) return false;
  const ways = /** @type {number[][][]} */ (Array.from({ length: WAYS }, () => [])),
    stops = [];
  for (const s of segments) {
    const [from, turn] = seenIn(s),
      n = Math.floor((turn / TURN) * WAYS) + 2;
    for (let k = 0; k < n; k++) ways[(wayOf(from) + k) % WAYS].push(s);
    stops.push(from, from + turn);
  }
  const half = stops.map((x) => ((x % Math.PI) + Math.PI) % Math.PI).sort((a, b) => a - b);
  // the line of the first segment met going one way: how far off it is, and which way it is nearest (or null)
  const met = (angle) => {
    const [x, y] = [Math.cos(angle), Math.sin(angle)],
      way = ways[wayOf(angle)],
      least = rayTo(way, x, y),
      s = least < Infinity && way.find((one) => rayTo([one], x, y) === least);
    if (!s) return null;
    const off = (s[0] * (s[3] - s[1]) - s[1] * (s[2] - s[0])) / Math.hypot(s[2] - s[0], s[3] - s[1]),
      square = Math.atan2(s[0] - s[2], s[3] - s[1]) + (off < 0 ? Math.PI : 0);
    // (how far round from the way looked it is nearest, under half a turn either way)
    return { off: Math.abs(off), round: Math.atan2(Math.sin(square - angle), Math.cos(square - angle)) };
  };
  return half.some((from, i) => {
    const wide = ((i + 1 < half.length ? half[i + 1] : half[0] + Math.PI) - from) / 2;
    if (wide < 1e-9) return false;
    const one = met(from + wide),
      two = one && met(from + wide + Math.PI);
    if (!one || !two) return false;
    // the line's length `t` round from the middle of the stretch, and no less than what each side is at its least
    const side = ({ off, round }, t) => off / Math.cos(t - round),
      least = (s) => side(s, Math.max(-wide, Math.min(wide, s.round)));
    if (least(one) + least(two) > most) return false;
    // (the length has one least value in a stretch: narrowed down on by thirds)
    let [lo, hi] = [-wide, wide];
    for (let k = 0; k < 24; k++) {
      const [t, u] = [lo + (hi - lo) / 3, hi - (hi - lo) / 3],
        [a, b] = [side(one, t) + side(two, t), side(one, u) + side(two, u)];
      if (Math.min(a, b) <= most) return true;
      if (a < b) hi = u;
      else lo = t;
    }
    return false;
  });
}

// The edges of an underside that nothing holds: each { a, b, m, len, across }, its ends, its middle, its length and,
// where it is the edge of a hole, the middle of the hole straight across from it (null elsewhere). An edge with the
// underside on one side of it only is on the outline (one with it on both is a T-junction inside it, which booleans
// leave); the other side is in a hole when every way out from there runs into the underside again (eight ways, an
// eighth of a turn apart), and outside it when one gets away. A gap narrower than a print line (line, mm) across is one
// the slicer closes over (a crack), and its edges are left out.
function freeEdges(polys, edges, count, held, line) {
  const candidates = edges.filter(([k]) => count.get(k) === 1).map(([, a, b]) => [a, b]);
  if (candidates.length < 3 || candidates.every(([a, b]) => held(a, b))) return [];
  const inFace = (pt) =>
    polys.some((p) => {
      // within a face of the underside, seen from above
      let sign = 0;
      for (let i = 0; i < p.length; i++) {
        const a = p[i],
          b = p[(i + 1) % p.length],
          c = (b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]);
        if (Math.abs(c) < 1e-12) continue;
        if (sign && Math.sign(c) !== sign) return false;
        sign = Math.sign(c);
      }
      return true;
    });
  const d = 2e-3,
    outline = [];
  for (const [a, b] of candidates) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) continue;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    const left = inFace([m[0] + n[0] * d, m[1] + n[1] * d]),
      right = inFace([m[0] - n[0] * d, m[1] - n[1] * d]);
    if (left === right) continue; // inside the underside (a T-junction), or a sliver
    outline.push({ a, b, m, out: left ? [-n[0], -n[1]] : n, held: held(a, b), len });
  }
  /** @param {number[]} q @param {number[]} along */
  const hit = (q, [dx, dy]) => {
    // how far a ray from q runs before it meets the outline (Infinity: it gets away)
    let best = Infinity;
    for (const { a, b } of outline) {
      const ex = b[0] - a[0],
        ey = b[1] - a[1],
        den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const wx = a[0] - q[0],
        wy = a[1] - q[1],
        t = (wx * ey - wy * ex) / den,
        u = (wx * dy - wy * dx) / den;
      if (t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t;
    }
    return best;
  };
  const free = [];
  for (const e of outline) {
    if (e.held) continue;
    const o = e.out,
      q = [e.m[0] + o[0] * d, e.m[1] + o[1] * d],
      across = hit(q, o);
    if (across < line) continue; // a crack, not a hole
    let enclosed = across < Infinity;
    for (let k = 1; k < 8 && enclosed; k++) {
      const t = (k * Math.PI) / 4,
        c = Math.cos(t),
        s = Math.sin(t);
      if (hit(q, [o[0] * c - o[1] * s, o[0] * s + o[1] * c]) === Infinity) enclosed = false;
    }
    free.push({
      a: e.a,
      b: e.b,
      m: e.m,
      len: e.len,
      across: enclosed ? [q[0] + (o[0] * across) / 2, q[1] + (o[1] * across) / 2] : null,
    });
  }
  return free;
}

// Edges ({ a, b }) joined into runs: those that follow on from one another end to end, but for a hairline
function runsOf(edges) {
  const meet = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= HAIRLINE,
    left = new Set(edges),
    runs = [];
  for (const first of left) {
    left.delete(first);
    const run = [first];
    for (const e of run)
      for (const f of left)
        if ([e.a, e.b].some((v) => meet(v, f.a) || meet(v, f.b))) {
          left.delete(f);
          run.push(f);
        }
    runs.push(run);
  }
  return runs;
}

// seams(polys) -> { gaps, tjunctions, hairlines, flipped }: edges not matched by a reverse edge, split into T-junctions
// (covered all along by reverse edges on the same line, or lying along a longer reverse edge), hairlines (within
// HAIRLINE of another face) and real gaps; and how many faces are turned inside out.
const FIRST_LARGE = 80,
  FIRST_SPRAWL = 8; // mm, and times a circle's outline: a part over 80 mm across whose first layer has eight times the edge a plain shape would
export const HAIRLINE = 0.01; // mm: a fortieth of a print line
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function pointToTriangle(p, a, b, c) {
  // Ericson, Real-Time Collision Detection 5.1.5
  const ab = vsub(b, a),
    ac = vsub(c, a),
    ap = vsub(p, a),
    d1 = vdot(ab, ap),
    d2 = vdot(ac, ap);
  const at = (q) => Math.hypot(...vsub(p, q)),
    mix = (u, v, w) => [0, 1, 2].map((k) => a[k] * u + b[k] * v + c[k] * w);
  if (d1 <= 0 && d2 <= 0) return at(a);
  const bp = vsub(p, b),
    d3 = vdot(ab, bp),
    d4 = vdot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return at(mix(1 - v, v, 0));
  }
  const cp = vsub(p, c),
    d5 = vdot(ab, cp),
    d6 = vdot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return at(mix(1 - w, 0, w));
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return at(mix(0, 1 - w, w));
  }
  const den = 1 / (va + vb + vc);
  return at(mix(1 - vb * den - vc * den, vb * den, vc * den));
}
/**
 * Open edges, sorted: real gaps, T-junctions (closed) and hairline seams (closed); and flipped, how many faces are
 * turned inside out (their edges are matched, by edges running the same way, so they are not gaps: see flipped()).
 * @param {Face[]} polys @param {number} [eps]
 * @param {{ looked: number }} [work] if given, `looked` is raised by each edge and face an open edge was measured
 *   against: the work done, which a test counts rather than timing seams()
 * @returns {{ gaps: number, tjunctions: number, hairlines: number, flipped: number }}
 */
export function seams(polys, eps = 1e-3, work) {
  const key = (v) => `${Math.round(v[0] / eps)},${Math.round(v[1] / eps)},${Math.round(v[2] / eps)}`,
    segs = [],
    keys = [],
    count = new Map();
  for (const p of polys)
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length],
        ka = key(a),
        kb = key(b);
      if (ka !== kb) {
        segs.push([a, b]);
        keys.push([ka, kb]);
        count.set(`${ka}|${kb}`, (count.get(`${ka}|${kb}`) || 0) + 1);
      }
    });
  // The open edges: not matched by a reverse edge, nor by an edge running the same way (a face turned inside out beside
  // it, counted by flipped, below)
  const open = keys.flatMap(([ka, kb], n) =>
    (count.get(`${kb}|${ka}`) || 0) > 0 || (count.get(`${ka}|${kb}`) || 0) > 1 ? [] : [n],
  );
  let gaps = 0,
    tjunctions = 0,
    hairlines = 0;
  if (open.length) {
    // Each open edge is measured against its neighbours only, found in a grid of cubes, not against every edge and
    // every face: on a mesh with holes or many T-junctions that took minutes (#512)
    // (each edge and face handed back to be measured is counted, when the caller asks)
    const tally = (list) => {
        if (work) work.looked += list.length;
        return list;
      },
      grid = segmentGrid(segs, eps),
      near = { along: (a, b) => tally(grid.along(a, b)), at: (p) => tally(grid.at(p)) };
    let faces; // made the first time an edge is neither covered nor within a longer one
    for (const n of open) {
      const [a, b] = segs[n],
        [ka, kb] = keys[n];
      if (tjunction(a, b, near, eps)) tjunctions++;
      else if (hairline(a, b, ka, kb, (faces ||= faceGrid(polys)), key, tally)) hairlines++;
      else gaps++;
    }
  }
  return { gaps, tjunctions, hairlines, flipped: flipped(polys, eps).size };
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// An open edge a-b is a T-junction when reverse edges on its line cover all of it, or it lies along a longer reverse
// edge: closed, for printing. (A point p is on a-b when going a, p, b is less than eps longer than a, b.)
function tjunction(a, b, near, eps) {
  const on = (p, u, v) => Math.abs(dist(u, p) + dist(p, v) - dist(u, v)) < eps,
    len = dist(a, b);
  // Reverse pieces on this edge, as stretches of it from b (0) to a (1): together they must cover all of it. They may
  // overlap (booleans can cut the faces on the other side in more than one way), so it's their union that counts.
  const along = near
    .along(a, b)
    .filter(([x, y]) => on(x, b, a) && on(y, b, a) && dist(b, x) < dist(b, y))
    .map(([x, y]) => [dist(b, x) / len, dist(b, y) / len])
    .sort((p, q) => p[0] - q[0]);
  let reach = 0;
  for (const [from, to] of along) {
    if (from > reach + (eps / len) * 10) break;
    reach = Math.max(reach, to);
  }
  if (along.length > 0 && reach >= 1 - (eps / len) * 10) return true;
  // part of a longer reverse edge
  return near.at(a).some(([x, y]) => on(a, y, x) && on(b, y, x) && dist(y, a) < dist(y, b) && dist(x, y) > len + eps);
}

// A seam whose middle lies within HAIRLINE of another face (not one of its own) is a hairline left by booleans, far
// narrower than anything the printer can make: closed, for printing
function hairline(a, b, ka, kb, faces, key, tally) {
  const mid = [0, 1, 2].map((k) => (a[k] + b[k]) / 2),
    own = (t) => t.some((v) => key(v) === ka) && t.some((v) => key(v) === kb);
  return tally(faces.at(mid)).some((t) => !own(t) && pointToTriangle(mid, ...t) < HAIRLINE);
}

// A grid of cubes (side cell, counted from lo) holding items by number: file(n, l, h) files item n in every cube the
// box l-h touches, or, when that is more than WIDE cubes, in a list of wide items; take(l, h) gives each item filed in
// a cube the box touches, and every wide item, once (to add to an earlier take's out, fresh false). Boxes are given
// as their two corners' coordinates, six numbers, as this runs for every edge of a mesh.
const WIDE = 64;
function cubes(items, cell, lo, hi) {
  const at = (v, k) => Math.floor((v - lo[k]) / cell),
    ny = at(hi[1], 1) + 3,
    nz = at(hi[2], 2) + 3,
    // a cube's number from its three places, shifted so the cubes just outside lo-hi count too (any further out may
    // share a number with another: that only brings an item more to measure)
    cube = (i, j, k) => ((i + 1) * ny + (j + 1)) * nz + (k + 1),
    filed = new Map(),
    wide = [],
    seen = new Uint32Array(items.length);
  let stamp = 0;
  const each = (lx, ly, lz, hx, hy, hz, fn) => {
    const i1 = at(hx, 0),
      j1 = at(hy, 1),
      k1 = at(hz, 2);
    for (let i = at(lx, 0); i <= i1; i++)
      for (let j = at(ly, 1); j <= j1; j++) for (let k = at(lz, 2); k <= k1; k++) fn(cube(i, j, k));
  };
  const put = (n) => (c) => {
    const list = filed.get(c);
    if (!list) filed.set(c, [n]);
    else if (list[list.length - 1] !== n) list.push(n); // (filed once, as a segment's points often share a cube)
  };
  const file = (n, lx, ly, lz, hx, hy, hz) => {
    if ((at(hx, 0) - at(lx, 0) + 1) * (at(hy, 1) - at(ly, 1) + 1) * (at(hz, 2) - at(lz, 2) + 1) > WIDE) wide.push(n);
    else each(lx, ly, lz, hx, hy, hz, put(n));
  };
  const take = (lx, ly, lz, hx, hy, hz, out = [], fresh = true) => {
    if (fresh) {
      stamp++;
      for (const n of wide) {
        seen[n] = stamp;
        out.push(items[n]);
      }
    }
    each(lx, ly, lz, hx, hy, hz, (c) => {
      const list = filed.get(c);
      if (list)
        for (const n of list)
          if (seen[n] !== stamp) {
            seen[n] = stamp;
            out.push(items[n]);
          }
    });
    return out;
  };
  return { file, take, wide };
}
function bounds3(points) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], p[k]);
      hi[k] = Math.max(hi[k], p[k]);
    }
  return { lo, hi };
}
// A cube about the size of the median of the given lengths, never so small the box lo-hi holds more than a few million
const cubeSide = (lengths, lo, hi, least) => {
  const sorted = Float64Array.from(lengths).sort(),
    volume = Math.max(1e-9, (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]));
  return Math.max(sorted[sorted.length >> 1] || 1, Math.cbrt(volume / 4e6), least);
};

// The edges filed by points along each, half a cube apart, so that along(a, b) finds every edge with both ends on a-b
// and at(p) every edge p lies on. An edge's points are on it within reach (going a, p, b less than eps longer than a,
// b puts p at most sqrt(len·eps/2 + eps²/4) off the line: the half-width of that ellipsoid), and within half a step,
// a quarter of a cube, of a filed point: so boxes reach + cell/4 about the filed points find them.
function segmentGrid(segs, eps) {
  const lengths = segs.map(([a, b]) => dist(a, b)),
    { lo, hi } = bounds3(segs.flat()),
    cell = cubeSide(lengths, lo, hi, 4 * eps),
    reach = Math.sqrt((lengths.reduce((m, l) => Math.max(m, l), 0) * eps) / 2 + (eps * eps) / 4) * 1.01 + eps,
    pad = reach + cell / 4,
    grid = cubes(segs, cell, lo, hi);
  // fn(x, y, z, s) at each point s along a-b, from a, half a cube apart
  const walk = (a, b, len, fn) => {
    const steps = Math.ceil(len / (cell / 2));
    for (let s = 0; s <= steps; s++)
      fn(a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps, a[2] + ((b[2] - a[2]) * s) / steps, s);
  };
  segs.forEach(([a, b], n) => {
    if (Math.ceil(lengths[n] / (cell / 2)) >= WIDE) grid.wide.push(n);
    else walk(a, b, lengths[n], (x, y, z) => grid.file(n, x, y, z, x, y, z));
  });
  const around = (x, y, z, out, fresh) => grid.take(x - pad, y - pad, z - pad, x + pad, y + pad, z + pad, out, fresh);
  return {
    along: (a, b) => {
      const out = [];
      walk(a, b, dist(a, b), (x, y, z, s) => around(x, y, z, out, s === 0));
      return out;
    },
    at: (p) => around(p[0], p[1], p[2], [], true),
  };
}

// The triangles of the faces, each filed in the cubes its box, grown by HAIRLINE, touches: at(p) finds every triangle
// within HAIRLINE of p
function faceGrid(polys) {
  const tris = polys.flatMap((t) => t.slice(1, -1).map((_, i) => [t[0], t[i + 1], t[i + 2]])),
    { lo, hi } = bounds3(tris.flat()),
    cell = cubeSide(
      tris.map((t) => Math.max(dist(t[0], t[1]), dist(t[1], t[2]), dist(t[2], t[0]))),
      lo,
      hi,
      2 * HAIRLINE,
    ),
    grid = cubes(tris, cell, lo, hi);
  tris.forEach((t, n) => {
    const { lo: l, hi: h } = bounds3(t);
    grid.file(n, l[0] - HAIRLINE, l[1] - HAIRLINE, l[2] - HAIRLINE, h[0] + HAIRLINE, h[1] + HAIRLINE, h[2] + HAIRLINE);
  });
  return { at: (p) => grid.take(p[0], p[1], p[2], p[0], p[1], p[2]) };
}

/**
 * The faces turned inside out: those whose corners run the other way round from the faces about them. Faces that meet
 * along an edge run along it in opposite directions when both point out; a face whose neighbours all run with it is
 * the wrong way round. Across each set of faces joined edge to edge, the fewer that disagree with the rest are the ones
 * turned (a solid turned wholly inside out is check()'s print.inside-out, not this).
 * @param {Face[]} polys @param {number} [eps] corners closer than this are one
 * @returns {Set<number>} the turned faces' places in polys
 */
export function flipped(polys, eps = 1e-3) {
  const key = (v) => `${Math.round(v[0] / eps)},${Math.round(v[1] / eps)},${Math.round(v[2] / eps)}`,
    edges = new Map();
  // (a sliver thinner than a hairline, its corners nearly in a line, as a boolean leaves, points no way at all: it
  // neither turns nor is turned)
  const thin = (p) => {
    const n = areaNormal(p),
      longest = Math.max(...p.map((v, k) => Math.hypot(...sub(p[(k + 1) % p.length], v))));
    return Math.hypot(...n) / (longest || 1) < HAIRLINE;
  };
  polys.forEach(
    (p, i) =>
      thin(p) ||
      p.forEach((a, k) => {
        const ka = key(a),
          kb = key(p[(k + 1) % p.length]);
        if (ka === kb) return;
        const e = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        if (!edges.has(e)) edges.set(e, []);
        edges.get(e).push([i, ka < kb ? 1 : -1]);
      }),
  );
  // each face's neighbours across an edge only two faces share, and whether they agree (run it opposite ways)
  const next = polys.map(() => []);
  for (const faces of edges.values())
    if (faces.length === 2) {
      const [[i, di], [j, dj]] = faces,
        agree = di !== dj;
      next[i].push([j, agree]);
      next[j].push([i, agree]);
    }
  const side = new Int8Array(polys.length).fill(-1),
    out = new Set();
  for (let s = 0; s < polys.length; s++) {
    if (side[s] >= 0) continue;
    const group = [s];
    side[s] = 0;
    for (let n = 0; n < group.length; n++)
      for (const [j, agree] of next[group[n]])
        if (side[j] < 0) {
          side[j] = agree ? side[group[n]] : 1 - side[group[n]];
          group.push(j);
        }
    const turned = group.filter((i) => side[i] === 1);
    for (const i of turned.length * 2 <= group.length ? turned : group.filter((g) => side[g] === 0)) out.add(i);
  }
  return out;
}

const SPANS = [2, 5, 20]; // layers: the spans a lean is held over (see islands)

// ---------- islands, a stage at a time ----------
// islands() draws each layer on a grid of pixels and compares it with the ones below. Its stages, in the order it runs
// them: the grid and what is done on it (pixelGrid), how far a layer may step out (stepsOut), the faces filed by layer
// (facesByLayer, flatsByLayer), a layer's cut (cutAt), the first layer's own measures (sprawlOf, fusedOf), what holds a
// layer (heldOn), what of it is not held (notHeld, leaning) and the regions that lie on nothing (floating).

/**
 * The grid a part's layers are drawn on, and what is done to a drawing on it: size, its pixels; fill, an outline's
 * segments drawn in; widen, a drawing widened by r pixels; open, what is narrower than a line taken out; at, where a
 * pixel is, mm. A drawing is one byte a pixel, row after row.
 * @typedef {{ nx: number, ny: number, size: number, pitch: number, half: number, lo: number[], hi: number[],
 *   fill: (segs: number[][][], into?: Uint8Array) => Uint8Array,
 * widen: (f: Uint8Array, r: number, into?: Uint8Array) => Uint8Array, open: (f: Uint8Array) => Uint8Array,
 *   at: (i: number, j: number) => number[] }} PixelGrid
 */
/**
 * The pixel is a quarter of a line, or coarser on a big part so a layer stays under about a million pixels; half is
 * half a line, in pixels.
 * @param {Face[]} polys @param {number} line @returns {PixelGrid}
 */
function pixelGrid(polys, line) {
  const { lo, hi } = bounds(polys),
    pitch = Math.max(line / 4, Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 1000),
    nx = Math.ceil((hi[0] - lo[0]) / pitch) + 6,
    ny = Math.ceil((hi[1] - lo[1]) / pitch) + 6,
    size = nx * ny,
    half = Math.max(1, Math.round(line / 2 / pitch));
  // Square windows, by running sums along each row and then each column: any (widen) or all (shrink) within r pixels
  // (the row pass's buffer and the running sums are kept from call to call; `out` is new unless a buffer is given for
  // a result that is used and dropped within the layer)
  const tmp = new Uint8Array(size),
    sum = new Int32Array(Math.max(nx, ny) + 1);
  const sweep = (f, r, all, out = new Uint8Array(size)) => {
    const w = 2 * r + 1;
    for (let j = 0; j < ny; j++) {
      // along x
      const row = j * nx;
      sum[0] = 0;
      for (let i = 0; i < nx; i++) sum[i + 1] = sum[i] + f[row + i];
      for (let i = 0; i < nx; i++) {
        const a = Math.max(0, i - r),
          b = Math.min(nx, i + r + 1),
          n = sum[b] - sum[a];
        tmp[row + i] = all ? (b - a === w && n === w ? 1 : 0) : n > 0 ? 1 : 0;
      }
    }
    for (let i = 0; i < nx; i++) {
      // then along y
      sum[0] = 0;
      for (let j = 0; j < ny; j++) sum[j + 1] = sum[j] + tmp[j * nx + i];
      for (let j = 0; j < ny; j++) {
        const a = Math.max(0, j - r),
          b = Math.min(ny, j + r + 1),
          n = sum[b] - sum[a];
        out[j * nx + i] = all ? (b - a === w && n === w ? 1 : 0) : n > 0 ? 1 : 0;
      }
    }
    return out;
  };
  const px = (x) => Math.floor((x - lo[0]) / pitch) + 3;
  // Scanline fill of outlines (segments [[x, y], [x, y]]), even-odd, a pixel row at a time
  const fill = (segs, into = new Uint8Array(size)) => {
    for (let j = 0; j < ny; j++) {
      const y = lo[1] + (j - 2.5) * pitch,
        xs = [];
      for (const [a, b] of segs)
        if (a[1] <= y !== b[1] <= y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        into.fill(1, j * nx + Math.max(0, px(xs[k])), j * nx + Math.max(0, Math.min(nx, px(xs[k + 1]))));
    }
    return into;
  };
  // Only what the printer can lay counts: each layer is opened by half a line (eroded, then grown back), so anything
  // narrower than a line, which the slicer drops, is not a region at all
  const eroded = new Uint8Array(size),
    widen = (f, r, into) => sweep(f, r, false, into),
    open = (f) => widen(sweep(f, half, true, eroded), half),
    at = (i, j) => [lo[0] + (i - 2.5) * pitch, lo[1] + (j - 2.5) * pitch];
  return { nx, ny, size, pitch, half, lo, hi, fill, widen, open, at };
}

/**
 * How far a layer may step out, in pixels: reach, past the one below; over, past the ones SPANS layers below; and
 * gapLayers, how many layers a breakaway support's gap may leave empty.
 * @param {PixelGrid} g @param {{ layer: number, overhang: number, support_gap: number }} printer
 * @returns {{ reach: number, over: number[], gapLayers: number }}
 */
function stepsOut(g, { layer, overhang, support_gap }) {
  // Pixels a layer may step out past the one below: its height times the tangent of the limit (measured from upright,
  // so a wall leaning 45° steps out one layer's height each layer), and a line beyond that: a line hanging out is held
  // by the one beside it
  const step = layer * Math.tan((overhang * Math.PI) / 180),
    reach = Math.ceil(step / g.pitch) + 2 * g.half;
  // That line's grace is for a ledge, once. A wall that leans on, layer after layer, would take it every layer (at
  // 0.2 mm layers and a 0.42 mm line, a 72° lean would pass), so each layer is also held against the ones SPANS
  // layers down, with the same single line's grace over the whole span: the longer a lean goes on, the nearer to the
  // limit it is held. The shortest span is two layers, so even a lean over two layers takes the grace once: a collar
  // leaning 75° over a millimetre, or a trapezoidal thread's flank, steps out half a line a layer and passed (#407).
  const over = SPANS.map((n) => Math.ceil((n * step) / g.pitch) + 2 * g.half);
  // A breakaway support: an underside a support gap above a flat top (the gap, or two layers, as check() takes it)
  // slices to a layer or two with nothing there. The layer over that gap is held by the layers within it below, so a
  // part on a breakaway support is not also an island (#407). Without a support_gap, every layer is held by the one
  // just below it only.
  const gapLayers = support_gap > 0 ? Math.floor(Math.max(1.5 * support_gap, 2 * layer) / layer + 1e-6) : 0;
  return { reach, over, gapLayers };
}

/**
 * The mesh's triangles, each with its lowest and highest z, filed under the layers whose middle it spans, so a layer
 * looks only at its own. (A face that ends right at a layer's middle is filed under it too: 9.1 / 0.2 - 0.5 comes out a
 * hair under 45, and a hole ending there was in no layer's list, so the layer was drawn with the hole filled in)
 * @param {Face[]} polys @param {number} floor the part's lowest z @param {number} layer @param {number} count layers
 * @returns {{ tri: number[][], from: number, to: number }[][]}
 */
function facesByLayer(polys, floor, layer, count) {
  const byLayer = Array.from({ length: count }, () => []);
  for (const p of polys)
    for (let i = 1; i < p.length - 1; i++) {
      const tri = [p[0], p[i], p[i + 1]],
        from = Math.min(tri[0][2], tri[1][2], tri[2][2]),
        to = Math.max(tri[0][2], tri[1][2], tri[2][2]),
        first = Math.max(0, Math.ceil((from - floor) / layer - 0.5 - 1e-6)),
        last = Math.min(count - 1, Math.floor((to - floor) / layer - 0.5 + 1e-6));
      if (first > last) continue;
      const face = { tri, from, to };
      for (let L = first; L <= last; L++) byLayer[L].push(face);
    }
  return byLayer;
}

/**
 * Each flat underside filed under the first layer over it: the one whose middle lies within a layer above it, and the
 * one cut right at its height too, when a layer's middle falls on it (which side of the cut it lies is then a toss).
 * @param {Face[]} flats @param {number} floor the part's lowest z @param {number} layer @param {number} count layers
 * @returns {Map<number, Face[]>}
 */
function flatsByLayer(flats, floor, layer, count) {
  const by = new Map();
  for (const p of flats) {
    const z0 = Math.min(...p.map((v) => v[2])),
      z1 = Math.max(...p.map((v) => v[2]));
    for (
      let L = Math.max(0, Math.floor((z0 - floor) / layer));
      L < count && floor + (L + 0.5) * layer <= z1 + layer + 1e-9;
      L++
    )
      if (floor + (L + 0.5) * layer > z0 - layer / 2) by.set(L, [...(by.get(L) || []), p]);
  }
  return by;
}

/**
 * A layer's outline: the segments the plane at z cuts from the faces filed under it.
 * @param {{ tri: number[][], from: number, to: number }[]} faces @param {number} z @returns {number[][][]}
 */
function cutAt(faces, z) {
  const segs = [];
  for (const { tri, from, to } of faces) {
    if (from > z || to < z) continue;
    const pts = [];
    for (let i = 0; i < 3; i++) {
      // Each edge cut from its lower end, so the two triangles that share it get the very same point. Taken from
      // either end, the point came out a rounding apart; when a pixel row fell right on it (the rows and the layers
      // on the same 0.2 mm grid, a 200 mm part at 0.2 mm layers), the row was filled in one layer and not the next,
      // and no layer was drawn the same as the one below (a 200 mm cube took six times as long as a 199 mm one)
      let a = tri[i],
        b = tri[(i + 1) % 3];
      if (a[2] > b[2]) [a, b] = [b, a];
      if (a[2] < z !== b[2] < z) {
        const u = (z - a[2]) / (b[2] - a[2]);
        pts.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]);
      }
    }
    if (pts.length === 2) segs.push(pts);
  }
  return segs;
}

// A buffer for a layer's drawing: a whole number of four bytes long, so two can be compared four pixels at a time
const drawing = (size) => new Uint8Array(new ArrayBuffer(Math.ceil(size / 4) * 4), 0, size);
/** Whether two drawings (of drawing's making) are the same @param {Uint8Array} p @param {Uint8Array} q */
function sameDrawing(p, q) {
  const a = new Uint32Array(p.buffer),
    b = new Uint32Array(q.buffer);
  for (let n = 0; n < a.length; n++) if (a[n] !== b[n]) return false;
  return true;
}

/**
 * How long a layer's outline is, against a circle's of the same area: 1 for a disc, more the more it's cut up.
 * @param {PixelGrid} g @param {Uint8Array} filled @returns {number}
 */
function sprawlOf({ nx, size, pitch }, filled) {
  let area = 0,
    edges = 0;
  for (let n = 0; n < size; n++)
    if (filled[n]) {
      area++;
      if (!filled[n - 1]) edges++;
      if (!filled[n + 1]) edges++;
      if (!filled[n - nx]) edges++;
      if (!filled[n + nx]) edges++;
    }
  return area ? (edges * pitch) / (2 * Math.sqrt(Math.PI * area * pitch * pitch)) : 0;
}

/**
 * A drawing's regions, numbered from 1: each pixel's region (0 for none), and how many there are.
 * @param {PixelGrid} g @param {Uint8Array} mask @returns {{ lab: Int32Array, n: number }}
 */
function numbered({ nx, size }, mask) {
  const lab = new Int32Array(size),
    stack = new Int32Array(size);
  let n = 0;
  for (let st = 0; st < size; st++) {
    if (!mask[st] || lab[st]) continue;
    n++;
    let top = 0;
    stack[top++] = st;
    lab[st] = n;
    while (top) {
      const e = stack[--top],
        i = e % nx;
      for (const d of [i + 1 < nx ? e + 1 : -1, i > 0 ? e - 1 : -1, e + nx < size ? e + nx : -1, e >= nx ? e - nx : -1])
        if (d >= 0 && mask[d] && !lab[d]) {
          lab[d] = n;
          stack[top++] = d;
        }
    }
  }
  return { lab, n };
}

// Whether a region other than `mine` lies within d pixels of pixel (i0, j0), in a square window
function meetsOther({ nx, ny }, lab, mine, i0, j0, d) {
  for (let j = Math.max(0, j0 - d); j <= Math.min(ny - 1, j0 + d); j++)
    for (let i = Math.max(0, i0 - d); i <= Math.min(nx - 1, i0 + d); i++) {
      const other = lab[j * nx + i];
      if (other && other !== mine) return true;
    }
  return false;
}

/**
 * On the first layer, the regions nearer each other than firstGap (the first layer spreads, and they print as one):
 * for each, a point between them and how far apart they are, mm. Each region is numbered; grown by half the gap, two
 * that meet were nearer than it, and where they meet is the spot.
 * @param {PixelGrid} g @param {Uint8Array} filled @param {number} firstGap @param {number} z
 * @returns {{ at: number[], gap: number }[]}
 */
function fusedOf(g, filled, firstGap, z) {
  const { nx, size, pitch } = g,
    own = numbered(g, filled);
  if (own.n < 2) return [];
  const r = Math.max(1, Math.round(firstGap / 2 / pitch)),
    grown = numbered(g, g.widen(filled, r)),
    seen = new Map(), // a grown region → the first of the layer's own regions in it
    spots = new Map(); // a grown region → the first pixel of a second one
  for (let e = 0; e < size; e++) {
    if (!own.lab[e]) continue;
    const region = grown.lab[e],
      first = seen.get(region);
    if (first == null) seen.set(region, own.lab[e]);
    else if (first !== own.lab[e] && !spots.has(region)) spots.set(region, e);
  }
  return [...spots.values()].map((e) => {
    // the gap itself: how far this pixel is from the other region, in pixels, by growing it until they meet
    const i = e % nx,
      j = Math.floor(e / nx);
    let d = 1;
    while (d <= 2 * r + 1 && !meetsOther(g, own.lab, own.lab[e], i, j, d)) d++;
    return { at: [...g.at(i, j), z], gap: +(Math.max(0, d - 1) * pitch).toFixed(2) };
  });
}

/**
 * Where a layer may lie: on the one below, or a step out from it, or across a breakaway support's gap, on what lies a
 * gap below. held and spare are buffers: held is written and given back, spare used within the call.
 * @param {PixelGrid} g @param {(Uint8Array | null)[]} under the layers under this one, the nearest first
 * @param {number} reach @param {Uint8Array} held @param {Uint8Array} spare @returns {Uint8Array}
 */
function heldOn(g, [below, ...further], reach, held, spare) {
  g.widen(below, reach, held);
  for (const far of further) {
    if (!far || far === below) continue;
    const over = g.widen(far, reach, spare);
    for (let n = 0; n < g.size; n++) if (over[n]) held[n] = 1;
  }
  return held;
}

/**
 * What lies right over a flat underside judged on its own (a bridge, a ledge), which is that finding's and not an
 * overhang here: each face drawn, and grown a pixel for the drawing's rounding. Null where there is none.
 * @param {PixelGrid} g @param {Face[] | undefined} flats the ones just under the layer @returns {Uint8Array | null}
 */
function overFlats(g, flats) {
  if (!flats) return null;
  const mask = new Uint8Array(g.size);
  for (const p of flats)
    g.fill(
      p.map((a, i) => [a, p[(i + 1) % p.length]]),
      mask,
    );
  return g.widen(mask, 1);
}

/**
 * How many of a layer's pixels are not held, and how many of those are not over a flat judged on its own.
 * @param {Uint8Array} filled @param {Uint8Array} held @param {Uint8Array | null} mask overFlats'
 * @param {(pixel: number) => void} found told each of the latter
 * @returns {{ unheld: number, out: number }}
 */
function notHeld(filled, held, mask, found) {
  let unheld = 0,
    out = 0;
  for (let n = 0; n < filled.length; n++)
    if (filled[n] && !held[n]) {
      unheld++;
      if (!mask || !mask[n]) {
        out++;
        found(n);
      }
    }
  return { unheld, out };
}

/**
 * How many pixels of a layer lean too far over a span: what isn't straight above the layer below, and lies out past
 * what the layer a span down allows. (What is straight above the layer below rests on it: the layers over a bridge,
 * say.) A pixel counts once, however many spans find it.
 * @param {PixelGrid} g @param {{ filled: Uint8Array, held: Uint8Array, below: Uint8Array, mask: Uint8Array | null }} layer
 * @param {(Uint8Array | null)[]} spanned the layers SPANS down, null where there is none @param {number[]} over stepsOut's
 * @param {Uint8Array} spare a buffer used within the call @param {(pixel: number) => void} found told each of them
 * @returns {number}
 */
function leaning(g, { filled, held, below, mask }, spanned, over, spare, found) {
  let leant = 0,
    counted = null;
  spanned.forEach((far, k) => {
    if (!far || far === below) return;
    const heldOver = g.widen(far, over[k], spare);
    for (let n = 0; n < g.size; n++)
      if (filled[n] && held[n] && !below[n] && !heldOver[n] && !(counted && counted[n]) && !(mask && mask[n])) {
        leant++;
        found(n);
        (counted ||= new Uint8Array(g.size))[n] = 1;
      }
  });
  return leant;
}

/**
 * A layer's regions that lie on nothing: those with no pixel within reach of the layer below.
 * @param {PixelGrid} g @param {Uint8Array} filled @param {Uint8Array} held @param {number} z
 * @returns {{ z: number, area: number, at: number[], cells: number[][] }[]}
 */
function floating(g, filled, held, z) {
  const { nx, size, pitch } = g,
    out = [],
    seen = new Uint8Array(size),
    stack = new Int32Array(size);
  let top = 0;
  const visit = (e) => {
    if (!filled[e] || seen[e]) return;
    seen[e] = 1;
    stack[top++] = e;
  };
  for (let start = 0; start < size; start++) {
    if (!filled[start] || held[start] || seen[start]) continue;
    let onSomething = false;
    const cells = [];
    visit(start);
    while (top) {
      const e = stack[--top],
        i = e % nx;
      cells.push(e);
      if (held[e]) onSomething = true;
      if (i + 1 < nx) visit(e + 1);
      if (i > 0) visit(e - 1);
      if (e + nx < size) visit(e + nx);
      if (e >= nx) visit(e - nx);
    }
    if (onSomething) continue;
    const ci = cells.reduce((s, e) => s + (e % nx), 0) / cells.length,
      cj = cells.reduce((s, e) => s + Math.floor(e / nx), 0) / cells.length;
    out.push({
      z: +z.toFixed(3),
      area: cells.length * pitch * pitch,
      at: [...g.at(ci, cj), z],
      cells: cells.map((e) => g.at(e % nx, Math.floor(e / nx))),
    });
  }
  return out;
}

/**
 * The slicer's view: the mesh cut at every layer, each layer's regions checked against the one below. A region that
 * overlaps nothing in the layer below, within the overhang reach (a layer's height over the tangent of the limit, so a
 * 45° wall counts as held), starts in mid-air: an island, which a printer lays on nothing. Each layer is drawn on a
 * grid of a quarter of the print line and opened by half a line, so anything narrower than a line (which the slicer
 * never extrudes) is not a region, and the rest is compared by pixels.
 * @param {Face[]} polys the closed mesh
 * @param {{ layer?: number, overhang?: number, line?: number, firstGap?: number, flats?: Face[], support_gap?: number, onLayer?: (layer: number, layers: number) => void }} printer
 *   layer height, overhang limit (degrees from vertical), the line width; firstGap: how far apart two parts must stand
 *   on the first layer; flats: flat undersides judged on their own (bridges, ledges), whose first layer is left out of
 *   the overhang, just over each face and nowhere else; support_gap: a breakaway support's gap, mm (a layer just over
 *   such a gap is held by what lies the gap below, or two layers, as check() takes it; none: by the layer below only);
 *   onLayer: called as each layer is cut (progress)
 * @returns {{ islands: { z: number, area: number, at: number[], cells: number[][] }[], layers: number, measured: number, overhang: number, overhangs: { area: number, at: number[], z: number[] }[], firstSprawl: number, fused: { at: number[], gap?: number }[] }}
 *   each island's layer (its z), its area (mm²), its centre, and its pixels' centres ([x, y], for whatever fixes it); how
 *   many layers were cut; how many of them were measured (a layer drawn the same as the one below is not: an upright
 *   cube is measured once, whatever its height); and overhang: the area (mm²) of layers lying further out than the one below can hold, but
 *   for what lies right over one of the flats; overhangs: where that is, a place at a time (what lies within a few
 *   millimetres of each other), the biggest first: its area, a point on it near its middle, and its lowest and highest
 *   layer, z; firstSprawl: the first layer's outline over a circle's of the same area
 *   (1 for a disc, more for a sprawling footprint); fused: on the first layer, where two parts stand nearer than
 *   firstGap (each at a point between them, and gap, how far apart, mm)
 */
export function islands(
  polys,
  { layer = 0.2, overhang = 45, line = LINE, firstGap = 0, flats = [], support_gap = 0, onLayer } = {},
) {
  if (!(layer > 0) || !(line > 0) || !(overhang > 0 && overhang < 90))
    throw new Error(
      `islands: layer and line are lengths above 0 and overhang an angle between 0 and 90 (got layer ${layer}, line ${line}, overhang ${overhang})`,
    );
  if (!polys.length)
    return { islands: [], layers: 0, measured: 0, overhang: 0, overhangs: [], firstSprawl: 0, fused: [] };
  const g = pixelGrid(polys, line),
    floor = g.lo[2],
    steps = stepsOut(g, { layer, overhang, support_gap }),
    count = Math.max(1, Math.round((g.hi[2] - floor) / layer)),
    byLayer = facesByLayer(polys, floor, layer, count),
    flatsBy = flatsByLayer(flats || [], floor, layer, count);
  const out = [],
    where = pointPlaces(g.pitch * g.pitch), // where the layers lie out too far
    history = []; // each layer's drawing, opened, for as long as a span or a gap looks back at it
  let below = null,
    prev = null, // the layer below as it was drawn, and an older drawing's buffer to draw this one in
    spare = null,
    overhangArea = 0,
    measured = 0, // layers drawn and measured (the rest were drawn the same as the one below)
    firstSprawl = 0, // the first layer's outline against a circle's of the same area
    fused = []; // on the first layer, regions nearer each other than firstGap
  const heldBuf = new Uint8Array(g.size),
    overBuf = new Uint8Array(g.size); // where this layer may lie, and where a layer further down holds it: used within a layer
  for (let L = 0; L < count; L++) {
    onLayer?.(L, count);
    const z = floor + (L + 0.5) * layer;
    // (two buffers in turn: this layer's drawing, and the one below's to compare it with)
    const raw = g.fill(cutAt(byLayer[L], z), (spare || drawing(g.size)).fill(0));
    // A layer drawn the same as the one below (an upright wall, most of most parts) lies wholly on it: nothing to measure
    const same = !!prev && sameDrawing(raw, prev);
    spare = prev;
    prev = raw;
    history.push(same ? below : null); // (filled in below, once this layer is drawn)
    if (history.length > SPANS.at(-1) + 1) history[history.length - SPANS.at(-1) - 2] = null; // older layers are let go
    if (same) continue;
    measured++;
    const filled = g.open(raw);
    history[L] = filled;
    if (L === 0) {
      firstSprawl = sprawlOf(g, filled);
      if (firstGap > 0) fused = fusedOf(g, filled, firstGap, z);
    }
    if (below) {
      const under = [below, ...history.slice(Math.max(0, L - steps.gapLayers - 1), L - 1).reverse()],
        held = heldOn(g, under, steps.reach, heldBuf, overBuf),
        mask = overFlats(g, flatsBy.get(L)),
        found = (n) => where.add(...g.at(n % g.nx, Math.floor(n / g.nx)), z),
        loose = notHeld(filled, held, mask, found),
        spanned = SPANS.map((n) => history[L - n] ?? null),
        leant = leaning(g, { filled, held, below, mask }, spanned, steps.over, overBuf, found);
      overhangArea += (loose.out + leant) * g.pitch * g.pitch;
      // An island is a region with no pixel within reach of the layer below, so only a region holding an unheld pixel
      // can be one. Most layers have none, and are done here.
      if (loose.unheld) out.push(...floating(g, filled, held, z));
    }
    below = filled;
  }
  return {
    firstSprawl,
    islands: out,
    layers: count,
    measured,
    overhang: overhangArea,
    overhangs: where.places(),
    fused,
  };
}

/**
 * A part's pieces (its faces joined where they share corners) and its tips: lowest points that hang, nothing within
 * drop mm above them and the surface staying narrow within hang mm (a spike or an icicle, not a smoothed dip).
 * @param {number[][][]} polys the part's triangles @param {number} [eps] mm, corners this close are one
 * @param {number} [drop] mm @param {number} [hang] mm
 * @returns {{ pieces: any[], tips: number[][] }}
 */
export function meshPieces(polys, eps = 1e-3, drop = 0.05, hang = 1) {
  const { pieces, tips } = piecesAndTips(polys, eps, drop, hang);
  return { pieces, tips };
}

// What meshPieces gives, and facesIn beside it: each piece's faces, a Map (check() asks which piece a support's top is of)
function piecesAndTips(polys, eps, drop, hang = 1) {
  const ids = new Map(),
    at = [],
    key = (v) => v.map((c) => Math.round(c / eps)).join(',');
  const faces = polys.map((p) =>
    p.map((v) => {
      const k = key(v);
      if (!ids.has(k)) {
        ids.set(k, at.length);
        at.push(v);
      }
      return ids.get(k);
    }),
  );
  const up = at.map((_, i) => i),
    find = (i) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
  const near = at.map(() => new Set()),
    facing = at.map(() => 0);
  // (a sliver thinner than a hairline, corners nearly in a line, faces nowhere: a boolean leaves them where a cone breaks
  // out of a face, and a point at the end of one is no tip hanging down, #393. It still joins the pieces)
  const sliver = polys.map((p) => {
    const longest = Math.max(...p.map((v, i) => Math.hypot(...sub(p[(i + 1) % p.length], v))));
    return Math.hypot(...areaNormal(p)) / (longest || 1) < HAIRLINE;
  });
  faces.forEach((f, n) => {
    if (sliver[n]) return;
    const z = areaNormal(polys[n])[2];
    for (const v of f) facing[v] += z;
  });
  faces.forEach((f, n) => {
    for (let i = 0; i < f.length; i++) {
      const a = f[i],
        b = f[(i + 1) % f.length];
      up[find(a)] = find(b);
      if (sliver[n]) continue;
      near[a].add(b);
      near[b].add(a);
    }
  });
  const by = new Map(),
    facesIn = new Map();
  for (const [n, f] of faces.entries()) {
    const r = find(f[0]),
      piece = by.get(r) ?? {
        volume: 0,
        box: { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] },
      };
    for (let i = 1; i < f.length - 1; i++) {
      const [a, b, c] = [at[f[0]], at[f[i]], at[f[i + 1]]];
      piece.volume += vdot(a, cross(b, c)) / 6;
    }
    for (const v of f)
      for (let k = 0; k < 3; k++) {
        piece.box.lo[k] = Math.min(piece.box.lo[k], at[v][k]);
        piece.box.hi[k] = Math.max(piece.box.hi[k], at[v][k]);
      }
    by.set(r, piece);
    if (!facesIn.has(piece)) facesIn.set(piece, []);
    facesIn.get(piece).push(polys[n]);
  }
  const pieces = [...by.values()].filter((p) => p.volume > eps).sort((a, b) => b.volume - a.volume);
  const tips = [];
  // A tip hangs: within hang of its point the surface stays narrow (a cone at 45° is as wide as it is tall). A dip in a
  // smoothed underside is shallow: within hang of it, the surface spreads wide, as far as the underside does.
  const narrow = (i) => {
    const seen = new Set([i]),
      todo = [i],
      v = at[i];
    while (todo.length) {
      for (const j of near[todo.pop()]) {
        if (seen.has(j) || at[j][2] > v[2] + hang) continue;
        if (Math.hypot(at[j][0] - v[0], at[j][1] - v[1]) > 2 * hang) return false;
        seen.add(j);
        todo.push(j);
      }
    }
    return true;
  };
  // A point can be joined to what holds it by slivers alone (#1135). Corners a sliver joins within drop of each other are
  // one point, split; and a corner that lies along a sliver's long edge touches the face beyond it, so that edge's ends
  // are its neighbours. Held when any of them, or of the corners they meet, comes no higher than drop above it
  let bySliver = null;
  const heldBySliver = (i) => {
    if (!bySliver) {
      bySliver = new Map();
      for (const [n, f] of faces.entries())
        if (sliver[n]) for (const v of f) bySliver.has(v) ? bySliver.get(v).push(f) : bySliver.set(v, [f]);
    }
    const top = at[i][2] + drop,
      point = new Set([i]),
      far = (a, b) => Math.hypot(...sub(at[a], at[b]));
    const low = (j) => !point.has(j) && at[j][2] <= top;
    for (const v of point)
      for (const f of bySliver.get(v) ?? []) for (const j of f) if (far(j, v) <= drop && at[j][2] <= top) point.add(j);
    for (const v of point) {
      if ([...near[v]].some(low)) return true;
      for (const f of bySliver.get(v) ?? []) {
        const longest = Math.max(...f.map((a, k) => far(a, f[(k + 1) % f.length])));
        const along = f.findIndex((a, k) => far(a, f[(k + 1) % f.length]) === longest),
          ends = [f[along], f[(along + 1) % f.length]];
        if (!ends.includes(v) && ends.some(low)) return true;
      }
    }
    return false;
  };
  at.forEach((v, i) => {
    if (!near[i].size || facing[i] >= 0 || [...near[i]].some((j) => at[j][2] - v[2] <= drop)) return;
    if (!narrow(i) || heldBySliver(i)) return;
    if (!tips.some((t) => Math.hypot(t[0] - v[0], t[1] - v[1], t[2] - v[2]) < 1)) tips.push(v);
  });
  return { pieces, tips, facesIn };
}
/**
 * The old name of meshPieces, kept for one release (#490): @rulecad/pcb's shape is its board outlines, and means
 * another thing, so this one is meshPieces.
 * @deprecated use meshPieces
 * @type {typeof meshPieces}
 */
export const shape = meshPieces;
