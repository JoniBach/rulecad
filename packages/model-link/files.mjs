// Print files from a model (@rulecad/model-link): their names, STL in and out, and the 3MF of the parts picked.
import { LIMITS, triangles, partsOf } from './model.mjs';
import { mendMesh } from './mesh.mjs';
import { bambu3mf } from './bambu3mf.mjs';
import { refuse, kindOf } from './refuse.mjs';
/**
 * @typedef {import('./model-link.mjs').Triangle} Triangle
 * @typedef {import('./model-link.mjs').Model} Model
 */

// ---------- files ----------
// A print file's extension at the end of a model's source: a model made from a file (an STL dropped on the model page)
// keeps the file's name as its source
const PRINT_FILE = /\.(stl|3mf)$/i;
/**
 * A file name for a model: its source or title, with what was picked if not everything, and the extension
 * (cap@0.6.0.stl, staggered-cap-2-4.3mf). A source that is itself a print file's name gives its extension up for the
 * one asked for: mid.stl is saved as mid.stl, or as mid.3mf, never as mid.stl.stl.
 * @param {{ src?: string, title?: string, set?: string }} m the model (its source, title and rule set are read)
 * @param {string} ext the extension, without its dot: stl or 3mf
 * @param {string} [picked] what was picked, if not everything
 * @returns {string} the file's name
 */
export const filename = (m, ext, picked = '') => {
  const last = String(m.src || m.title || 'model')
    .split('/')
    .pop();
  const name = last.replace(PRINT_FILE, '') || 'model';
  const said = [name, m.set && m.set.replace(/,/g, '-'), picked].filter(Boolean).join('-');
  return `${said.replace(/[^\w@.=-]+/g, '-')}.${ext}`;
};

/**
 * A fab zip's name as JLCPCB's upload takes it: letters, digits, _ and - before .zip, and none of the words it
 * refuses (eval, copy, convert, confirm). So module@0.7.1-fab.zip is saved as module-v0_7_1-fab.zip
 */
export const fabName = (name) =>
  `${
    String(name)
      .replace(/\.zip$/i, '')
      .replace(/@/g, '-v')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/eval|copy|convert|confirm/gi, (w) => `${w[0]}_${w.slice(1)}`)
      .replace(/^[_-]+|[_-]+$/g, '') || 'board-fab'
  }.zip`;

// Which parts a file holds: all the printed ones (references are only there to check a fit), or the indices picked
// keep: which parts, as a Set of their places in partsOf(m), or a function of each part and its place
const chosen = (what, m, keep) => {
  if (!m?.p || !m.t)
    refuse(
      'link.input',
      `${what}: give a model, { q, p, t }, as fromTriangles(), fromParts() or decode() makes one (got ${kindOf(m)}); for triangles as they are, use stlFile([triangles])`,
      { field: 'm', got: m },
    );
  return partsOf(m).filter((x, i) =>
    keep ? (typeof keep === 'function' ? keep(x, i) : keep.has(i)) : x[1] !== 'reference',
  );
};

// Binary STL (mm): the parts picked, as one mesh, each part mended (mesh) as for 3MF.
// fromSTL(bytes) -> triangles [[[x, y, z] ×3], …] from an STL file, binary or text (ASCII). Units are as the file has
// them (millimetres, by convention). Throws on anything that isn't an STL. A file of more triangles than a link can hold
// (LIMITS.triangles) is refused, unless options.limit says how many to take: a page that only shows and checks a model
// (the viewer's drop screen) reads a larger one, and refuses only to make a link of it. limit: Infinity takes any.
// Some programs pad a binary file: fewer bytes over than one more triangle would take are left unread.
/** An STL file's triangles, binary or text. @param {ArrayBuffer | Uint8Array} bytes binary or text STL @param {{ limit?: number }} [options] limit: the most triangles to read (a link's, LIMITS.triangles, unless given) @returns {Triangle[]} */
export function fromSTL(bytes, { limit = LIMITS.triangles } = {}) {
  // (a limit that is not a count, NaN above all, would let every file through)
  if (typeof limit !== 'number' || !(limit >= 0))
    throw new Error(`fromSTL: limit must be a number of triangles (or Infinity), not ${limit}`);
  const over = (n) =>
    new Error(
      limit === LIMITS.triangles
        ? `${n} triangles: more than a link can hold (${LIMITS.triangles})`
        : `${n} triangles: more than can be read here (${limit})`,
    );
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  // binary: a header, a count, then 50 bytes a triangle. extra: the bytes over that size
  const count = u8.byteLength >= 84 ? view.getUint32(80, true) : -1,
    extra = u8.byteLength - (84 + count * 50);
  const text = count >= 0 && extra === 0 ? '' : new TextDecoder().decode(u8),
    isText = /^\s*solid\b/i.test(text) && /\bvertex\b/i.test(text); // (keywords in any case: some exporters write SOLID, VERTEX)
  const padded = count > 0 && extra > 0 && extra < 50 && !isText;
  if ((count >= 0 && extra === 0) || padded) {
    if (count > limit) throw over(count);
    const tris = [];
    for (let i = 0, o = 84; i < count; i++, o += 50)
      tris.push([0, 1, 2].map((v) => [0, 1, 2].map((k) => view.getFloat32(o + 12 + v * 12 + k * 4, true))));
    if (tris.some((t) => t.some((p) => p.some((c) => !Number.isFinite(c)))))
      throw new Error('this STL file is damaged: some of its corners are not numbers');
    return tris;
  }
  if (!isText)
    refuse(
      'link.stl',
      count > 0 && extra > 0
        ? `this isn't an STL file: as a binary STL it would hold ${count} triangles in ${84 + count * 50} bytes, and it has ${extra} bytes extra`
        : "this isn't an STL file",
      { field: 'bytes', got: bytes, ...(count > 0 && extra > 0 ? { extra } : {}) },
    );
  // The corners' numbers read one match at a time and kept in one flat list, and the triangles made only once the file
  // is known to be within the limit: a list of every match, with a corner for each, took 2.4 GB and 7 s to turn away a
  // 99 MB text STL of short lines (2.5 million triangles), enough to stop a browser tab
  const xyz = [],
    vertex = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi;
  for (let m; (m = vertex.exec(text));) xyz.push(Number(m[1]), Number(m[2]), Number(m[3]));
  const corners = xyz.length / 3;
  if (corners % 3 || !xyz.every(Number.isFinite)) throw new Error('this STL file is damaged');
  if (corners / 3 > limit) throw over(corners / 3);
  const at = (i) => [xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]];
  return Array.from({ length: corners / 3 }, (_, i) => [at(i * 3), at(i * 3 + 1), at(i * 3 + 2)]);
}

// generator: the name the file says made it (rulecad by default)
/** A binary STL of the printed parts (or those kept). @param {Model} m @param {Set<number> | ((part: any[], index: number) => boolean)} [keep] the parts to write: their places in partsOf(m), or a test of each @param {{ generator?: string }} [options] @returns {Uint8Array} */
export function stl(m, keep, { generator = 'rulecad' } = {}) {
  return stlFile(
    chosen('stl', m, keep).map((x) => triangles(m, x)),
    { generator, name: m.src || m.title || '' },
  );
}

// stlFile(parts) -> a binary STL of parts given as triangles (each a list of triangles in mm), as one mesh, each part
// mended (mesh) as for 3MF: what stl() writes from a link, and `cad export --stl` from a design. The triangles stay where
// they are drawn (a slicer places an STL on its bed itself).
/** A binary STL of parts given as triangles. @param {Triangle[][]} parts each part's triangles @param {{ generator?: string, name?: string }} [options] name: what the file's header says it is @returns {Uint8Array} */
export function stlFile(parts, { generator = 'rulecad', name = '' } = {}) {
  const work = { budget: 2e6 + 100 * parts.reduce((n, p) => n + p.length, 0) }; // one mend budget for the file
  const tris = parts.flatMap((p) => {
      const { verts, tris: t } = mendMesh(p, work);
      return t.map((ids) => ids.map((i) => verts[i]));
    }),
    buf = new ArrayBuffer(84 + 50 * tris.length),
    dv = new DataView(buf);
  const head = `${generator} ${name}`.slice(0, 80);
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i) & 0x7f);
  dv.setUint32(80, tris.length, true);
  tris.forEach(([a, b, c], i) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1;
    n = n.map((x) => x / l);
    [...n, ...a, ...b, ...c].forEach((x, k) => dv.setFloat32(84 + 50 * i + 4 * k, x, true));
  });
  return new Uint8Array(buf);
}

/**
 * The printed thing a part belongs to: key-1-1.cap.legend -> key-1-1.cap, case.body -> case; a single object's parts
 * (cap, legend, pillar) are all one thing
 */
export const thingOf = (name) => {
  const bits = String(name).split('.');
  return bits.length > 2 ? bits.slice(0, -1).join('.') : bits.length > 1 ? bits[0] : '';
};

// 3MF of the parts picked, in Bambu Studio's layout (bambu3mf): one object per printed thing, its parts on their AMS
// slots (parts' sixth field; slot 1 without one).
/** A 3MF in Bambu Studio's layout, each part on its filament slot. @param {Model} m @param {Set<number> | ((part: any[], index: number) => boolean)} [keep] the parts to write: their places in partsOf(m), or a test of each @param {{ generator?: string }} [options] @returns {Promise<Uint8Array>} */
export async function threemf(m, keep, { generator = 'rulecad' } = {}) {
  const things = new Map();
  for (const x of chosen('threemf', m, keep)) {
    const id = thingOf(x[0]);
    if (!things.has(id)) things.set(id, []);
    things
      .get(id)
      .push({ name: id ? x[0].split('.').pop() : x[2] || x[0], triangles: triangles(m, x), slot: x[5] || 1 });
  }
  return bambu3mf(
    [...things].map(([id, parts]) => ({ name: id || m.title || 'model', parts })),
    { title: m.title, generator, ...(m.material ? { material: m.material } : {}) },
  );
}
