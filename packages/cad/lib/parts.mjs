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
