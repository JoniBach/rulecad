// A model's own data (@rulecad/model-link): its corners on a grid and its triangles, its parts, and the placed-shapes
// form spread out into one model. Data only. Runs in browsers and Node.
import { refuse, kindOf } from './refuse.mjs';
/**
 * @typedef {import('./model-link.mjs').Triangle} Triangle
 * @typedef {import('./model-link.mjs').Model} Model
 */

export const LIMITS = {
  vertices: 200000,
  triangles: 400000,
  shapes: 512,
  places: 2048,
  views: 32,
  viewSize: 4e6,
  sheet: 5000,
  fab: 8,
  fabSize: 8e6, // a fab zip, in base64 characters // every keycap with its own legend is its own shape
  size: 1e5, // mm: no corner further than this from the origin (a link is a part or an assembly, not a map)
  text: 2000, // characters in a title, a name or a label
  bytes: 160e6, // of a link once unpacked: its views at their largest, and the biggest model, with room to spare
  // characters in a link's token (#m=…) that a browser's address can hold: Chrome opens a link of 2.03 million
  // characters and fails on 3 million (about 6.3 characters a triangle, so near 300,000 triangles). A short link's Gist
  // holds a token of any length, so up to LIMITS.triangles.
  address: 2e6,
};

// A filament slot: one of the printer's filament feeders, numbered from 1 (Bambu's AMS units hold 4 each, 16 at most)
export const SLOTS = 16;
export const slotOk = (s) => Number.isInteger(s) && s >= 1 && s <= SLOTS;
export const SLOT_PROBLEM = `a part's filament slot must be a whole number from 1 to ${SLOTS}`;

/**
 * A model ({ q, p, t }) from triangles, three corners [x, y, z] each, shared corners merged on a grid about a
 * five-thousandth of the model's size (q, in mm: a corner moves by up to half of it along each axis).
 * @param {Triangle[]} tris @returns {{ q: number, p: number[], t: number[] }}
 */
export function fromTriangles(tris) {
  // (triangles: three corners each; a quad or a polygon is split into a fan, not passed through as a broken model)
  if (tris.some((t) => !Array.isArray(t) || t.length < 3))
    throw new Error('fromTriangles: each face needs three corners or more');
  if (tris.some((t) => t.length > 3))
    tris = tris.flatMap((t) => (t.length === 3 ? [t] : t.slice(1, -1).map((_, i) => [t[0], t[i + 1], t[i + 2]])));
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]; // a loop: spreading big models overflows the stack
  for (const tri of tris)
    for (const v of tri)
      for (let k = 0; k < 3; k++) {
        if (v[k] < lo[k]) lo[k] = v[k];
        if (v[k] > hi[k]) hi[k] = v[k];
      }
  const extent = tris.length ? Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : 0;
  const q = Number((10 ** Math.floor(Math.log10(extent / 5000 || 1))).toPrecision(1));
  const p = [],
    t = [],
    index = new Map();
  for (const tri of tris) {
    const ids = tri.map((v) => {
      const g = v.map((c) => Math.round(c / q)),
        k = g.join(',');
      if (!index.has(k)) {
        index.set(k, p.length / 3);
        p.push(...g);
      }
      return index.get(k);
    });
    if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[0] !== ids[2]) t.push(...ids); // snapping can collapse slivers
  }
  return { q, p, t };
}

// fromParts([{ name, role, label, triangles }]) -> { q, p, t, parts }: shared corners merged across parts.
/** A model from its parts, one or more, all on one grid. @param {{ name: string, role?: 'part' | 'support' | 'reference', label?: string, slot?: number, triangles: Triangle[] }[]} list @returns {{ q: number, p: number[], t: number[], parts: any[] }} */
export function fromParts(list) {
  if (!Array.isArray(list) || !list.length)
    refuse('link.input', `fromParts: give the model's parts, [{ name, triangles }, …] (got ${kindOf(list)})`, {
      field: 'list',
      got: list,
    });
  list.forEach((x, i) => {
    if (!Array.isArray(x?.triangles))
      refuse(
        'link.input',
        `fromParts: part ${i + 1} needs its triangles, a list of three [x, y, z] corners each (got ${kindOf(x?.triangles)})`,
        { field: `list[${i}].triangles`, got: x?.triangles },
      );
  });
  return joined(list);
}
// fromParts() once its list is known to be sound; spread() comes here itself, as a link may place no shapes at all (an
// assembly of nothing yet), which is a model of no parts and not a mistake
function joined(list) {
  const m = fromTriangles(list.flatMap((x) => x.triangles)),
    parts = [];
  // fromTriangles drops triangles that snapping collapses, so count each part's survivors in order
  let kept = 0;
  const grid = (v) => v.map((c) => Math.round(c / m.q)).join(',');
  for (const x of list) {
    const first = kept;
    for (const tri of x.triangles) {
      const k = tri.map(grid);
      if (k[0] !== k[1] && k[1] !== k[2] && k[0] !== k[2]) kept++;
    }
    parts.push([
      x.name,
      x.role || 'part',
      x.label || x.name,
      first,
      kept - first,
      ...(x.slot > 1 ? [Number(x.slot)] : []),
    ]);
  }
  return { ...m, parts };
}

// Triangles in mm: [[[x,y,z] ×3], …], all of them or one part's ([name, role, label, first, count]).
/** The model's triangles in mm, or one part's. @param {Model} m @param {any[]} [part] one of partsOf(m) @returns {Triangle[]} */
export function triangles(m, part) {
  const v = (i) => [m.p[3 * i] * m.q, m.p[3 * i + 1] * m.q, m.p[3 * i + 2] * m.q],
    out = [];
  const [from, to] = part ? [part[3] * 3, (part[3] + part[4]) * 3] : [0, m.t.length];
  for (let i = from; i < to; i += 3) out.push([v(m.t[i]), v(m.t[i + 1]), v(m.t[i + 2])]);
  return out;
}

/**
 * The model's parts, always at least one: [[name, role, label, first, count, slot?]] (first and count: its run of
 * triangles). Give one to triangles(m, part) for its triangles.
 * @param {Model} m @returns {any[][]}
 */
export const partsOf = (m) =>
  m.parts?.length ? m.parts.filter((x) => x[1] !== 'pose') : [['body', 'part', m.title || 'model', 0, m.t.length / 3]];
/**
 * The shapes parts take only in poses (role "pose"), with their places: [{ k, part }]
 * @param {Model} m @returns {{ k: number, part: any[] }[]}
 */
export const posesOf = (m) => (m.parts || []).map((part, k) => ({ k, part })).filter((x) => x.part[1] === 'pose');

// (the copies made, once the shapes and places are known to be sound; SPREAD: the fields it makes)
export const SPREAD = ['q', 'p', 't', 'parts'];
export function spread(m) {
  const { shapes, place, ...meta } = m;
  const list = place.map(([i, ...rest], n) => {
    const sh = shapes[i],
      t = rest.slice(0, 12);
    const at = ([x, y, z]) => [
      t[0] * x + t[1] * y + t[2] * z + t[3],
      t[4] * x + t[5] * y + t[6] * z + t[7],
      t[8] * x + t[9] * y + t[10] * z + t[11],
    ];
    return {
      name: rest[12] || `${sh.label || 'shape'} ${n + 1}`,
      role: sh.role || 'part',
      label: sh.label || 'shape',
      slot: sh.slot,
      triangles: triangles(sh).map((tri) => tri.map(at)),
    };
  });
  return { ...meta, ...joined(list) };
}

// fromShapes(parts) for tools: [{ shape, role, label, triangles (local), matrix: 12 numbers, name }] -> { shapes, place }
export function fromShapes(list) {
  const index = new Map(),
    shapes = [],
    place = [];
  for (const x of list) {
    if (!index.has(x.shape)) {
      index.set(x.shape, shapes.length);
      shapes.push({
        role: x.role,
        label: x.label,
        ...(x.slot > 1 ? { slot: Number(x.slot) } : {}),
        ...fromTriangles(x.triangles),
      });
    }
    place.push([index.get(x.shape), ...x.matrix, x.name]);
  }
  return { shapes, place };
}
