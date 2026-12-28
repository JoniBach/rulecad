// A design's result as parts, and its shapes as faces: no file or process access, so the sandboxed runner
// (sandbox-run.mjs) uses them as the build does.
import jscad from '@jscad/modeling';
import { CadError, near } from './errors.mjs';

// A design's result split into its shapes and, for a lamina mechanism (@rulecad/flexures lamina()), what its checks
// found and how it moves: plain data, so it crosses the sandbox and the cache with the parts.
export function unpack(made) {
  const isLamina =
    made &&
    typeof made === 'object' &&
    !Array.isArray(made) &&
    made.mechanism &&
    made.parts &&
    Array.isArray(made.findings);
  if (!isLamina) return { shapes: made, mechanism: null };
  return {
    shapes: made.parts,
    mechanism: {
      ...made.mechanism,
      findings: made.findings,
      energy: made.energy,
      ...(made.frames ? { frames: made.frames } : {}),
    },
  };
}

// What main(v) is given: the values and the tool's helpers (extras). Rules the code reads directly
// (v.mx.housing_top) are noted in `read`, so estimates a design relies on get flagged. A name that isn't there is
// refused: a misspelt v.widht would otherwise come through as undefined, and quietly draw another shape. `optional`
// names may be absent: the display's own inputs, and what only some designs get (layouts, problems, the board engine).
// A helper the design reached for is noted as `:<name>` (':frames'): no rule's name holds a colon. A release records
// the rule sets v.frames reads only for a design that used it.
export function watch(values, extras = {}, optional = []) {
  const read = new Set(),
    may = new Set([...optional, 'layouts', 'problems', 'pcb', 'then', 'toJSON']);
  const given = {
    ...Object.fromEntries(
      Object.entries(values).map(([k, x]) => [
        k,
        x && typeof x === 'object'
          ? new Proxy(x, {
              get: (t, r) => {
                if (typeof r === 'string' && r in t) read.add(`${k}.${r}`);
                return t[r];
              },
            })
          : x,
      ]),
    ),
    ...extras,
  };
  const v = new Proxy(given, {
    get: (t, r) => {
      if (typeof r === 'string' && Object.hasOwn(extras, r)) read.add(`:${r}`);
      if (typeof r !== 'string' || r in t || may.has(r)) return t[r];
      const guess = near(r, Object.keys(t));
      throw new CadError(
        'design.unknown',
        `v.${r}: the design has no variable "${r}"${guess ? ` (did you mean "${guess}"?)` : ''}. Add it to the .json's variables, or its rule set to "uses"`,
      );
    },
  });
  return { v, read };
}

// A design's result as parts: named ({ cap, pillar }) or one unnamed shape ("body").
export function named(result, meta) {
  const isShape = (r) => Array.isArray(r) || jscad.geometries.geom3.isA(r) || jscad.geometries.geom2.isA(r);
  const entries = isShape(result) ? [['body', result]] : Object.entries(result || {});
  const empty = (g) => g == null || (Array.isArray(g) && !g.length);
  if (!entries.some(([, g]) => !empty(g)))
    throw new CadError(
      'design.empty',
      'main() returned no shape: return a JSCAD solid, or named parts ({ cap, pillar })',
    );
  for (const k of Object.keys(meta))
    if (!meta[k].optional && !entries.some(([n, g]) => n === k && !empty(g)))
      throw new Error(`parts in the .json lists "${k}", but main() returns no such part`);
  return entries
    .filter(([name, g]) => !(empty(g) && meta[name]?.optional))
    .map(([name, g]) => {
      const m = meta[name] || {};
      if (m.role && !['part', 'support'].includes(m.role)) throw new Error(`part ${name}: role is part or support`);
      // The solid for booleans (fit checks) is JSCAD's own, exactly; a cached build restores the very same faces
      const geometry = solid(g);
      return {
        name,
        role: m.role || 'part',
        label: m.label || name,
        ...(m.filament ? { filament: m.filament } : {}),
        ...(m.mirror === false ? { mirror: false } : {}),
        geometry,
        polygons: polygons(g),
        triangles: polygons(g, { triangulate: true }),
      };
    });
}

// A part's result as one JSCAD solid with its transforms applied (several solids become one set of faces), and back from
// the exact faces a cache keeps: the same numbers, so booleans on a cached build agree with a fresh one.
const { geom3, poly3 } = jscad.geometries;
export const solid = (g) =>
  geom3.create(
    [g]
      .flat(Infinity)
      .filter((x) => geom3.isA(x))
      .flatMap((x) => geom3.toPolygons(x)),
  );
export const faces = (g) => geom3.toPolygons(g).map((p) => p.vertices.map((v) => [v[0], v[1], v[2]]));
export const fromFaces = (list) => geom3.create(list.map((vs) => poly3.create(vs)));

/**
 * Any JSCAD result -> polygons (corner lists), transforms applied. triangulate: also split faces at T-junctions (a
 * corner of one face in the middle of a neighbour's edge, left by booleans) so every edge pairs up, as slicers want.
 */
export function polygons(result, { triangulate = false } = {}) {
  const { geom3, geom2 } = jscad.geometries;
  const out = [];
  for (const g of [result].flat(Infinity)) {
    if (geom2.isA(g)) throw new Error("2D shapes can't be printed or shown: extrude them first");
    if (!geom3.isA(g)) continue;
    const fixed = jscad.modifiers.generalize({ snap: true, triangulate }, g);
    for (const p of geom3.toPolygons(fixed)) out.push(p.vertices.map((v) => [v[0], v[1], v[2]]));
  }
  if (!out.length) throw new Error('the design has no 3D shapes');
  return out;
}

/**
 * A part's triangles with each corner back where its solid has it. named's are snapped to a grid that grows with the part
 * (JSCAD's measureEpsilon: 2.4 µm on a plate 400 x 300 mm), so a face read from them lies up to half a step off the
 * solid the overlap check measures, and a nut placed on it stood that far into the part (issue #1001). The triangles are
 * the same ones, edge to edge: their corners alone move, each by no more than the snapping had moved it.
 * @param {object} geometry the part's solid, as named gives it (a JSCAD geom3)
 * @param {number[][][]} triangles its triangles, as named gives them
 * @returns {number[][][]}
 */
export function unsnapped(geometry, triangles) {
  const step = jscad.measurements.measureEpsilon(geometry);
  if (!(step > 0)) return triangles;
  const corner = cornersOf(geometry, step),
    at = new Map(); // where each corner goes, by the corner as it is
  for (const v of triangles.flat()) if (!at.has(v.join())) at.set(v.join(), corner(v));
  // What is no corner of the solid is the middle JSCAD fans a face of five corners or more from: the mean of the face's
  // corners, so it goes to their mean where they now are, in the face's own plane
  const round = new Map();
  for (const t of triangles)
    t.forEach((v, i) => {
      const k = v.join();
      if (at.get(k)) return;
      if (!round.has(k)) round.set(k, new Map());
      for (const w of [t[(i + 1) % 3], t[(i + 2) % 3]]) round.get(k).set(w.join(), at.get(w.join()) ?? w);
    });
  for (const [k, ring] of round) {
    const all = [...ring.values()];
    at.set(
      k,
      [0, 1, 2].map((c) => all.reduce((sum, w) => sum + w[c], 0) / all.length),
    );
  }
  return triangles.map((t) => t.map((v) => at.get(v.join())));
}
// A solid's corners, looked up by where a grid of `step` puts them: a function giving the corner a snapped one was, or
// null where none was near
function cornersOf(geometry, step) {
  const cell = (v) => v.map((x) => Math.round(x / step)),
    corners = new Map();
  for (const p of geom3.toPolygons(geometry))
    for (const v of p.vertices) {
      const k = cell(v).join();
      if (!corners.has(k)) corners.set(k, [v[0], v[1], v[2]]); // (of corners the grid makes one, one: no seam opens)
    }
  // (a part of several solids is snapped solid by solid, each on a finer grid of its own, so its corner may lie in a cell
  // beside: the nearest within half a step)
  const beside = [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((c) => [a, b, c])));
  return (v) => {
    const [i, j, k] = cell(v),
      own = corners.get(`${i},${j},${k}`);
    if (own) return own;
    let best = null,
      least = step / 2;
    for (const [a, b, c] of beside) {
      const w = corners.get(`${i + a},${j + b},${k + c}`),
        far = w ? Math.max(...w.map((x, n) => Math.abs(x - v[n]))) : Infinity;
      if (far < least) [best, least] = [w, far];
    }
    return best;
  };
}
