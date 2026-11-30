// Model links: a printable model in a URL fragment. The fragment never reaches the web
// host, so a public page can open private designs. Data only, never code. Runs in browsers and Node (18+).
//
//   https://<host>/#m=1.<base64url(deflate-raw(JSON))>[&get=stl|3mf]
//   JSON: { title, version, src, set, material, orientation, rules: [[label, value, unit]], q, p, t, parts }
//     p: [x, y, z, …] whole multiples of q (mm); t: [a, b, c, …] triangles as vertex indices, counter-clockwise
//     seen from outside; Z up, the bed at z = 0.
//     parts (optional): [[name, role, label, first, count, slot?]], runs of triangles in t; role "support" is printed,
//     then removed; slot is the part's AMS slot, a whole number from 1 to 16 (1 without one). Without parts, the whole model is one part. Role
//     "pose": another shape of a part, shown only in a pose (a flexure bent; see motion.swap), never printed or checked;
//     these come after the parts they stand in for.
//     views (optional): [[name, svg]], 2D drawings shown beside the 3D model (a board's copper, a schematic); "Group:
//     view" names share a tab. The page shows them as images, so nothing in them runs.
//     fab (optional): [{ name, zip }], a board's files for its fab (Gerbers, drill files, BOM, placement), each a zip
//     file's name and its bytes in base64: the page offers each as a download, as it is. decode() refuses one that is
//     not a zip of a board's files (by their extensions: see FAB_FILE).
//   Or placed shapes, for things made of repeated parts (nine keys): each shape once, then where each copy goes:
//     { …, shapes: [{ role, label, slot?, q, p, t }], place: [[shape, a, b, c, d, e, f, g, h, i, j, k, l, name?]] }
//     (a 3 × 4 transform by rows, in mm). decode() expands them, so the rest of the page sees one model.
//   motion (optional): joints a page can move, each part with its item (see "motion" below); without it, nothing moves.
//   task, steps, wires, build (optional, what a machine's link adds; see "a machine's link" below). Data, read as text.
// "1." is the format version: newer pages must keep reading old links.

/** @typedef {[[number, number, number], [number, number, number], [number, number, number]]} Triangle corners in mm, counter-clockwise seen from outside, Z up */
/** @typedef {{ title?: string, version?: string, src?: string, material?: string, orientation?: string, fab?: { name: string, zip: string }[], rules?: [string, any, string][], q?: number, p?: number[], t?: number[], parts?: any[], shapes?: any[], place?: any[], views?: [string, string][], motion?: any }} Model */

export const VERSION = 1;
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
  bytes: 160e6,
}; // of a link once unpacked: its views at their largest, and the biggest model, with room to spare

const b64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
// most: stop reading once this many bytes have come out (a small link can unpack to a great deal)
async function pipe(bytes, stream, most = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(),
    chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) {
      await reader.cancel();
      throw Object.assign(new Error('model too big for a link'), { tooBig: true });
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

// fromTriangles([[[x,y,z] ×3], …]) -> { q, p, t }: shared corners merged on a grid ~1/5000 of the model's size.
/** @param {Triangle[]} tris @returns {{ q: number, p: number[], t: number[] }} */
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
/** @param {{ name: string, role?: 'part' | 'support' | 'reference', label?: string, slot?: number, triangles: Triangle[] }[]} list @returns {{ q: number, p: number[], t: number[], parts: any[] }} */
export function fromParts(list) {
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

/**
 * A model as a link token ('1.' + compressed data), for #m= in a URL. Checked first, as decode() checks it: a model the
 * page would turn away is refused here, when the link is made, not when someone opens it.
 * @param {Model} model @returns {Promise<string>} @throws an Error saying what is wrong with the model
 */
export async function encode(model) {
  const errors = problems(model && Array.isArray(model.shapes) ? expand(model) : model);
  if (errors.length) throw new Error(errors[0]);
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(model)), new CompressionStream('deflate-raw'));
  return `${VERSION}.${b64(bytes)}`;
}

// The model link's parts from a location hash: { token, gist, get }. A short link (#s=<id>) names a GitHub Gist
// holding the token.
/** @param {string} hash location.hash @returns {{ token: string | null, gist: string | null, get: string | null }} */
export function parseHash(hash) {
  const params = new URLSearchParams(String(hash).replace(/^#/, ''));
  return { token: params.get('m'), gist: params.get('s'), get: params.get('get') };
}

// The token from a short link's Gist (GitHub's API allows this without signing in, about 60 times an hour).
/** A short link's token, from its GitHub Gist. @param {string} id @returns {Promise<string>} */
export async function fromGist(id) {
  if (!/^[0-9a-f]{20,40}$/i.test(String(id))) throw new Error("this short link's ID isn't a Gist ID");
  const r = await fetch(`https://api.github.com/gists/${id}`);
  if (r.status === 404) throw new Error('This short link points to a Gist that no longer exists.');
  if (!r.ok) throw new Error(`GitHub didn't send the model (${r.status}). Try again in a minute.`);
  const f = (await r.json()).files?.['model.txt'];
  if (!f) throw new Error('This Gist holds no model.');
  return (f.truncated ? await (await fetch(f.raw_url)).text() : f.content).trim();
}

/** A link token back to a model, checked: damaged, newer or oversized links are refused. @param {string} token @returns {Promise<Model>} */
export async function decode(token) {
  const m = String(token || '').match(/^(\d+)\.([\w-]+)$/);
  if (!m) throw new Error("this isn't a model link");
  if (Number(m[1]) > VERSION) throw new Error(`this link needs a newer page (format ${m[1]})`);
  let model;
  try {
    model = JSON.parse(
      new TextDecoder().decode(await pipe(unb64(m[2]), new DecompressionStream('deflate-raw'), LIMITS.bytes)),
    );
  } catch (e) {
    if (e?.tooBig) throw e;
    throw new Error('This link is damaged: it may have been cut short when it was shared. Copy the whole link again.');
  }
  if (model && Array.isArray(model.shapes)) model = expand(model);
  const errors = problems(model);
  if (errors.length) throw new Error(errors[0]);
  return model;
}

function problems(m) {
  if (!m || typeof m !== 'object' || !Array.isArray(m.p) || !Array.isArray(m.t)) return ['no model in the link'];
  if (typeof m.q !== 'number' || !Number.isFinite(m.q) || !(m.q > 0)) return ['bad grid size'];
  if (m.p.length % 3 || m.t.length % 3) return ['broken model data'];
  if (m.p.length / 3 > LIMITS.vertices || m.t.length / 3 > LIMITS.triangles) return ['model too big for a link'];
  const n = m.p.length / 3,
    far = LIMITS.size / m.q;
  if (m.p.some((x) => !Number.isInteger(x)) || m.t.some((i) => !Number.isInteger(i) || i < 0 || i >= n))
    return ['broken model data'];
  if (m.p.some((x) => Math.abs(x) > far))
    return [`a corner is more than ${LIMITS.size / 1000} m from the origin: too far for a link`];
  // what the page and the file writers read as text is text, and short
  for (const k of ['title', 'version', 'src', 'set', 'material', 'orientation'])
    if (m[k] != null && (typeof m[k] !== 'string' || m[k].length > LIMITS.text)) return [`broken ${k}`];
  if (
    m.sheet != null &&
    (!Array.isArray(m.sheet) ||
      m.sheet.length > LIMITS.sheet ||
      m.sheet.some((r) => !Array.isArray(r) || r.length > 9 || r.some((c) => typeof c !== 'string')))
  )
    return ['broken rules sheet'];
  if (Array.isArray(m.views) && m.views.length > LIMITS.views)
    return [`${m.views.length} flat views: more than a link can hold (${LIMITS.views})`];
  if (
    m.views != null &&
    (!Array.isArray(m.views) ||
      m.views.some(
        (v) =>
          !Array.isArray(v) || typeof v[0] !== 'string' || typeof v[1] !== 'string' || v[1].length > LIMITS.viewSize,
      ))
  )
    return ['broken views'];
  if (
    m.fab != null &&
    (!Array.isArray(m.fab) ||
      m.fab.length > LIMITS.fab ||
      m.fab.some(
        (f) =>
          !f ||
          typeof f.name !== 'string' ||
          !/^[\w@.+-]{1,200}\.zip$/.test(f.name) ||
          typeof f.zip !== 'string' ||
          f.zip.length > LIMITS.fabSize ||
          !/^[A-Za-z0-9+/]*={0,2}$/.test(f.zip),
      ))
  )
    return ['broken fab files'];
  // the page offers each fab file under its own "Download for JLCPCB" button, so each must be what it says: a zip of a
  // board's files, and nothing else (a link could otherwise hand out any file at all from the project's own site)
  if (m.fab != null && m.fab.some((f) => !fabZipOk(f.zip)))
    return [
      "the link's fab file is not a board's zip (Gerbers, drill files, parts list and placement): the link may be damaged, or was not made by rulecad",
    ];
  if (m.motion != null && !motionOk(m.motion, m.parts?.length ?? 1)) return ['broken motion'];
  if (m.task != null && !taskOk(m.task)) return ['broken task'];
  if (m.steps != null && !stepsOk(m.steps)) return ['broken step file'];
  if (m.wires != null && !wiresOk(m.wires)) return ['broken wires'];
  if (m.show != null && m.show !== 'built') return ['broken show'];
  if (
    m.parts != null &&
    (!Array.isArray(m.parts) ||
      m.parts.some(
        (x) =>
          !Array.isArray(x) ||
          x
            .slice(0, 3)
            .some((name, k) =>
              k === 2 && name == null ? false : typeof name !== 'string' || name.length > LIMITS.text,
            ) ||
          !Number.isInteger(x[3]) ||
          !Number.isInteger(x[4]) ||
          x[3] < 0 ||
          x[4] < 0 ||
          x[3] + x[4] > m.t.length / 3,
      ))
  )
    return ['broken parts list'];
  // a part's filament slot is written into the 3MF's settings for the slicer: a whole number, never text
  if (m.parts != null && m.parts.some((x) => x.length > 5 && x[5] != null && !slotOk(x[5]))) return [SLOT_PROBLEM];
  if (m.slot != null && !slotOk(m.slot)) return [SLOT_PROBLEM]; // (a placed shape's, checked before it is expanded)
  // parts may share triangles, but all of them together are held to the link's limit: a short list of parts each
  // naming every triangle would otherwise make the file writers write (and mend) the model hundreds of times over.
  // The list itself is held to an assembly's limit on places: a long list of empty parts made the 3MF writer write
  // hundreds of megabytes of part names for nothing.
  if (m.parts != null && (m.parts.length > LIMITS.places || m.parts.reduce((n, x) => n + x[4], 0) > LIMITS.triangles))
    return ['model too big for a link'];
  if (m.rules != null && !rulesOk(m.rules)) return [RULES_PROBLEM];
  if (m.build != null) {
    const bad = buildProblem(m.build);
    if (bad) return [bad];
  }
  // every piece of text the page shows is short, wherever it is (a name in the motion, a cell of the rules sheet, a
  // view's name): only a view's drawing and a fab file's bytes are long, and they have limits of their own
  const long = longText(m);
  if (long)
    return [
      `a piece of text in the link's ${FIELD_NAMES[long.at] || `"${long.at}"`} is ${long.length} characters long, more than a link may hold (${LIMITS.text}): the link may be damaged, or was not made by rulecad`,
    ];
  return [];
}

// What a link's fields are called on the page, for a message that says where the trouble is
const FIELD_NAMES = {
  rules: 'rules card',
  sheet: 'rules sheet',
  views: 'flat views',
  parts: 'parts list',
  motion: 'motion',
  build: 'build page',
  task: 'task',
  steps: 'step file',
  wires: 'wires',
  fab: 'fab files',
};
// The first string (or object key) in the link longer than LIMITS.text, as { at: the top-level field, length }; or
// null. Read without recursion, so a deeply nested link can't overflow the stack. The model's numbers (p, t) are
// skipped, and so are the two long strings a link may carry: a view's drawing (views[n][1]) and a fab file's bytes.
function longText(m) {
  const stack = [];
  for (const [k, v] of Object.entries(m)) {
    if (k.length > LIMITS.text) return { at: k.slice(0, 40), length: k.length };
    if (k === 'p' || k === 't') continue;
    if (k === 'views' && Array.isArray(v))
      v.forEach((x) => stack.push([k, Array.isArray(x) ? [x[0], ...x.slice(2)] : x]));
    else if (k === 'fab' && Array.isArray(v))
      v.forEach((x) => stack.push([k, x && typeof x === 'object' ? { ...x, zip: '' } : x]));
    else stack.push([k, v]);
  }
  while (stack.length) {
    const [at, v] = stack.pop();
    if (typeof v === 'string') {
      if (v.length > LIMITS.text) return { at, length: v.length };
    } else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) {
        if (k.length > LIMITS.text) return { at, length: k.length };
        if (typeof x === 'string' || (x && typeof x === 'object')) stack.push([at, x]);
      }
  }
  return null;
}

// The rules card: [[label, value, unit?]], each label text, each value text or a number, each unit text if given
const RULES_PROBLEM = 'broken rules card: each of its lines must be a name, a value and (if it has one) a unit';
const rulesOk = (rules) =>
  Array.isArray(rules) &&
  rules.length <= LIMITS.sheet &&
  rules.every(
    (r) =>
      Array.isArray(r) &&
      r.length >= 2 &&
      r.length <= 3 &&
      typeof r[0] === 'string' &&
      (typeof r[1] === 'string' || (typeof r[1] === 'number' && Number.isFinite(r[1]))) &&
      (r[2] == null || typeof r[2] === 'string'),
  );

// The build page's known sections, by the shape the page reads them in: a list is [item], an object { field }, a
// field ending in ? may be missing (or null). 'obj' is any object, 'num' a number, 'text' text, 'cell' what a table
// cell shows (text, a number, true or false, or nothing). Only what the page takes apart is held here: the rest is
// written as text, and plain() keeps it to data. A section may instead be { error } (what cad couldn't make), or null.
const cells = ['cell'];
const BUILD_SECTIONS = {
  list: {
    'bought?': [{ items: cells }],
    'fasteners?': [{ from: cells }],
    'wires?': [{ runs: cells }],
    'printed?': ['obj'],
    totals: { 'pack?': 'obj', 'noMassFor?': cells },
    'cut?': {
      marks: [{ ops: cells, items: cells }],
      stock: [{ buy: ['obj'], bars: [{ cuts: ['obj'] }] }],
      rules: 'obj',
    },
  },
  beams: { 'sheets?': [{ items: cells }] },
  plates: { plates: [{ parts: ['obj'] }] },
  wires: [{ current: 'num' }],
  order: {
    'stuck?': { text: 'text' },
    'steps?': [{ items: cells, 'load?': cells, fasteners: [{ 'tighten?': 'obj' }] }],
  },
  frame: {
    'stuck?': { text: 'text' },
    'steps?': [{ 'lines?': cells, 'shown?': cells, 'now?': cells }],
    'notFlat?': ['obj'],
    'torques?': [{ fasteners: cells }],
    'bays?': ['obj'],
  },
  machine: { task: 'obj', axes: [{ limits: cells, 'homing?': 'obj' }] },
};
const BUILD_TITLES = {
  list: 'What to buy',
  beams: 'Cut-and-drill sheets',
  plates: 'Plates',
  wires: 'Wiring',
  order: 'Assembly',
  frame: 'Building the frame',
  machine: 'Machine settings',
};
function fits(x, spec) {
  if (spec === 'text') return typeof x === 'string';
  if (spec === 'num') return typeof x === 'number' && Number.isFinite(x);
  if (spec === 'cell') return x == null || ['string', 'number', 'boolean'].includes(typeof x);
  if (!x || typeof x !== 'object') return false;
  if (spec === 'obj') return !Array.isArray(x);
  if (Array.isArray(spec)) return Array.isArray(x) && x.every((y) => fits(y, spec[0]));
  if (Array.isArray(x)) return false;
  return Object.entries(spec).every(([k, s]) => {
    const optional = k.endsWith('?'),
      v = x[optional ? k.slice(0, -1) : k];
    return optional && v == null ? true : fits(v, s);
  });
}
// What's wrong with the build page, in words, or ''
function buildProblem(b) {
  if (!plain(b) || Array.isArray(b) || typeof b !== 'object')
    return `broken build page: it holds something other than text and numbers, or a piece of text longer than a link may hold (${LIMITS.text} characters)`;
  for (const [k, spec] of Object.entries(BUILD_SECTIONS)) {
    const s = b[k];
    if (s == null) continue;
    const ok =
      s && typeof s === 'object' && !Array.isArray(s) && 'error' in s ? typeof s.error === 'string' : fits(s, spec);
    if (!ok)
      return `broken build page: its part "${BUILD_TITLES[k]}" is not in the form the page reads (the link may be damaged, or made by another version of cad)`;
  }
  return '';
}

// A filament slot: one of the printer's filament feeders, numbered from 1 (Bambu's AMS units hold 4 each, 16 at most)
const SLOTS = 16;
const slotOk = (s) => Number.isInteger(s) && s >= 1 && s <= SLOTS;
const SLOT_PROBLEM = `a part's filament slot must be a whole number from 1 to ${SLOTS}`;

// The extensions a board's fab zip holds: Gerbers (.gbr, and the Protel names: .gtl top copper, .g1 an inner layer,
// .gko the outline, .gm1 a mechanical layer, …), drill files (.drl, .xln), the parts list and placement (.csv, .pos)
// and notes (.txt). KiCad's .gbrjob is a Gerber job file. Nothing that runs, nothing a browser shows as a page.
const FAB_FILE = /\.(gbr|gbrjob|g[tb][lops]|gko|gm\d*|gml|g\d+|drl|xln|csv|pos|txt)$/i;
// A fab file's bytes (base64) are a zip of board files only: its directory read for the names (nothing is
// unpacked), every entry a file with a fab extension (or a folder), no name climbing out of the zip or holding a
// control character or a colon, and a zip from its first byte (a program with a zip stuck on its end is still a
// program). The entries the directory lists must fill the zip from its first byte to the directory, end to end, so no
// file hides between them: an unzipper that reads the entries one after another, not the directory, finds the same
// files. Unzippers differ in what else they read, so each of those is held to one answer too:
// - each entry's own header says what its directory record says (name, sizes, packing), so a reader of the headers
//   ends each entry where the directory does; and no entry has its sizes after its bytes (flag 8), which only
//   unpacking could check;
// - no comments on the zip or its entries, and no zip64 records: free bytes there could hold a second directory that
//   some unzippers read instead of the first;
// - no extra field naming the file again (Info-ZIP's Unicode name, 0x7075, which some unzippers use in place of the
//   name read here), and no entry that is a link to another file (Unix file type in its attributes: files and folders
//   only).
// rulecad's own zip() writes none of these.
function fabZipOk(b64) {
  let z;
  try {
    z = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  } catch {
    return false;
  }
  const dv = new DataView(z.buffer),
    u32 = (o) => dv.getUint32(o, true),
    u16 = (o) => dv.getUint16(o, true);
  if (z.length < 22 + 30 || u32(0) !== 0x04034b50) return false;
  const end = z.length - 22; // the end record, with no comment after it
  if (u32(end) !== 0x06054b50 || u16(end + 20) !== 0 || u16(end + 4) || u16(end + 6) || u16(end + 8) !== u16(end + 10))
    return false;
  if (u32(end - 20) === 0x07064b50) return false; // a zip64 locator
  const count = u16(end + 10),
    names = new TextDecoder('utf-8', { fatal: true }),
    dir = u32(end + 16),
    spans = [];
  let at = dir;
  if (!count || dir + u32(end + 12) !== end) return false;
  const same = (a, b, n) => {
    for (let k = 0; k < n; k++) if (z[a + k] !== z[b + k]) return false;
    return true;
  };
  // an extra field's records, [id, size, data…]: well formed, and none of the kinds above
  const extraOk = (o, n) => {
    for (let e = o; e < o + n; e += 4 + u16(e + 2))
      if (e + 4 > o + n || e + 4 + u16(e + 2) > o + n || u16(e) === 0x7075 || u16(e) === 0x0001) return false;
    return true;
  };
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || u32(at) !== 0x02014b50) return false;
    const n = u16(at + 28),
      x = u16(at + 30),
      local = u32(at + 42),
      flags = u16(at + 8),
      method = u16(at + 10);
    if (at + 46 + n + x > end || u16(at + 32) || u16(at + 34)) return false; // (no entry comment, one disk)
    let name;
    try {
      name = names.decode(z.subarray(at + 46, at + 46 + n));
    } catch {
      return false;
    }
    // (and the same in the entry's own header: an unzipper that reads those must find the same files, the same size)
    if (local + 30 + n > dir || u32(local) !== 0x04034b50 || u16(local + 26) !== n || !same(local + 30, at + 46, n))
      return false;
    if (flags & ~0x806 || (method !== 0 && method !== 8) || u16(local + 6) !== flags || u16(local + 8) !== method)
      return false;
    if (u32(local + 14) !== u32(at + 16) || u32(local + 18) !== u32(at + 20) || u32(local + 22) !== u32(at + 24))
      return false;
    if (!extraOk(at + 46 + n, x) || !extraOk(local + 30 + n, u16(local + 28))) return false;
    const type = (u32(at + 38) >>> 16) & 0o170000; // a Unix file type: none, a file or a folder
    if (type && type !== 0o100000 && !(type === 0o040000 && name.endsWith('/'))) return false;
    if (!name || /^[/\\]|(^|[/\\])\.\.([/\\]|$)|[\x00-\x1f\x7f:]/.test(name)) return false;
    if (!name.endsWith('/') && !FAB_FILE.test(name)) return false;
    // where the entry ends: its header, name, extra field and packed bytes
    spans.push([local, local + 30 + n + u16(local + 28) + u32(at + 20)]);
    at += 46 + n + x;
  }
  if (at !== end) return false;
  spans.sort((a, b) => a[0] - b[0]);
  let next = 0;
  for (const [from, to] of spans) {
    if (from !== next) return false;
    next = to;
  }
  return next === dir;
}

/**
 * What's wrong with a model's data, as findings (the kit's one result shape): [{ level: 'fail', text, code: 'link.data' }],
 * empty when it's sound.
 * @param {any} m @returns {{ level: 'fail', text: string, code: string }[]}
 */
export function check(m) {
  return problems(m).map((text) => ({ level: 'fail', text, code: 'link.data' }));
}

// A link's motion, as data: numbers where numbers go, items and joints that exist, nothing that could run
const nums = (a, n) =>
  Array.isArray(a) && (n == null || a.length === n) && a.every((x) => typeof x === 'number' && Number.isFinite(x));
function motionOk(mo, places) {
  if (
    !mo ||
    typeof mo !== 'object' ||
    !Array.isArray(mo.items) ||
    !Array.isArray(mo.joints) ||
    mo.items.length > LIMITS.places ||
    mo.joints.length > LIMITS.places
  )
    return false;
  const n = mo.items.length,
    item = (i) => Number.isInteger(i) && i >= -1 && i < n;
  if (mo.items.some((x) => !Array.isArray(x) || typeof x[0] !== 'string' || !(x.length === 1 || nums(x.slice(1), 12))))
    return false;
  if (
    mo.joints.some(
      (j) =>
        !j ||
        typeof j.id !== 'string' ||
        !Object.hasOwn(DOFS, j.type) ||
        (j.cone != null && !nums([j.cone])) ||
        !item(j.parent) ||
        !item(j.child) ||
        j.child < 0 ||
        !nums(j.a, 12) ||
        !nums(j.b, 12) ||
        !Array.isArray(j.dofs) ||
        j.dofs.length !== DOFS[j.type].length ||
        !j.dofs.every((d) => nums(d, 3)) ||
        (j.type === 'path' &&
          !(
            Array.isArray(j.path) &&
            j.path.length >= 2 &&
            j.path.length <= LIMITS.places &&
            j.path.every((p) => nums(p, 3))
          )) ||
        (j.follow != null && !(Array.isArray(j.follow) && typeof j.follow[0] === 'string' && nums(j.follow.slice(1)))),
    )
  )
    return false;
  if (!Array.isArray(mo.part) || mo.part.length !== places || !mo.part.every(item)) return false;
  if (
    mo.poses != null &&
    (typeof mo.poses !== 'object' ||
      Object.values(mo.poses).some(
        (p) => !p || typeof p !== 'object' || Object.values(p).some((v) => !(typeof v === 'number' || nums(v))),
      ))
  )
    return false;
  const pair = (x) => Array.isArray(x) && x.length === 2 && x.every((i) => Number.isInteger(i) && i >= 0 && i < places);
  if (
    mo.swap != null &&
    (typeof mo.swap !== 'object' ||
      Object.entries(mo.swap).some(([n, list]) => !mo.poses?.[n] || !Array.isArray(list) || !list.every(pair)))
  )
    return false;
  if (
    mo.sequence != null &&
    !(
      mo.sequence &&
      Array.isArray(mo.sequence.names) &&
      mo.sequence.names.every((n) => typeof n === 'string' && mo.joints.some((j) => j.id === n)) &&
      Array.isArray(mo.sequence.q) &&
      mo.sequence.q.length <= LIMITS.places &&
      mo.sequence.q.every((row) => nums(row, mo.sequence.names.length)) &&
      typeof mo.sequence.period === 'number' &&
      mo.sequence.period > 0
    )
  )
    return false;
  return mo.allow == null || (Array.isArray(mo.allow) && mo.allow.every(pair));
}

// ---------- a machine's link ----------
//   task: { tool, item, point: [x, y, z], plane: { at, u, v, n, width, height }, elbow?, speed?, accuracy?, deflection?,
//           terms?: [[joint index in the chain, name, degrees, kind]], loads?: [{ item (index), at: [x, y, z], mass } |
//           { joint, value }], gravity?: [x, y, z], torque?: [{ joint, available }], heat?: { motor, case, softening } }:
//     the tool's anchor as chainFromMotion takes it (@rulecad/robots), the plane the pen moves on, and what the margins
//     read at each pose: error terms (degrees) carried to the tool, masses carried beyond each joint, what each motor gives.
//   steps: a step file from cad plot, cut down by compactSteps: { name, machine?, names, spu, start, b, drawn }.
//     b: blocks, [kind, milliseconds, stroke, …axis steps]; kind 0 travel, 1 draw, 2 pen up, 3 pen down (those last two
//     are only [kind, milliseconds]). drawn: lines, [stroke, [x, y, z, …] in 0.01 mm, [predicted error in microns, per
//     point] | null], stroke matching a block's.
//   wires: [[id, [[item (index, -1 fixed), x, y, z], …]]], routes drawn faint, moving with their items; never parts.
//   build: the build page's content, read as text and numbers (the shopping list, plates, wiring, steps, settings).
//   show (optional): 'built', an assembly shown as the thing built: its references drawn solid, as its parts are.
const INT = 2 ** 31;
const int = (x) => Number.isInteger(x) && Math.abs(x) < INT;
const text = (x) => typeof x === 'string' && x.length <= LIMITS.text;
// Only data: strings in bounds, finite numbers, booleans, null, and arrays or plain objects of those
function plain(x, depth = 0) {
  if (x === null || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)) || text(x)) return true;
  if (depth > 8 || typeof x !== 'object') return false;
  return Array.isArray(x)
    ? x.length <= LIMITS.places * 4 && x.every((y) => plain(y, depth + 1))
    : Object.keys(x).length <= 200 && Object.values(x).every((y) => plain(y, depth + 1));
}
function taskOk(t) {
  if (
    !t ||
    typeof t !== 'object' ||
    !text(t.tool) ||
    !text(t.item) ||
    !nums(t.point, 3) ||
    !t.plane ||
    !['at', 'u', 'v', 'n'].every((k) => nums(t.plane[k], 3)) ||
    !(t.plane.width > 0) ||
    !(t.plane.height > 0)
  )
    return false;
  if (
    t.terms != null &&
    !(
      Array.isArray(t.terms) &&
      t.terms.every((x) => Array.isArray(x) && Number.isInteger(x[0]) && text(x[1]) && nums([x[2]]) && text(x[3]))
    )
  )
    return false;
  if (
    t.loads != null &&
    !(
      Array.isArray(t.loads) &&
      t.loads.every(
        (l) =>
          l &&
          typeof l === 'object' &&
          (typeof l.joint === 'string' ? nums([l.value]) : Number.isInteger(l.item) && nums(l.at, 3) && nums([l.mass])),
      )
    )
  )
    return false;
  if (
    t.torque != null &&
    !(Array.isArray(t.torque) && t.torque.every((x) => x && text(x.joint) && nums([x.available])))
  )
    return false;
  if (t.gravity != null && !nums(t.gravity, 3)) return false;
  for (const k of ['speed', 'accuracy', 'deflection']) if (t[k] != null && !nums([t[k]])) return false;
  return (
    (t.elbow == null || ['left', 'right'].includes(t.elbow)) &&
    (t.heat == null || (text(t.heat.motor) && nums([t.heat.case, t.heat.softening], 2)))
  );
}
function stepsOk(x) {
  if (
    !x ||
    typeof x !== 'object' ||
    !Array.isArray(x.names) ||
    !x.names.every(text) ||
    !nums(x.spu, x.names.length) ||
    !nums(x.start, x.names.length) ||
    !Array.isArray(x.b) ||
    !Array.isArray(x.drawn)
  )
    return false;
  const n = x.names.length;
  if (
    x.b.some(
      (r) =>
        !Array.isArray(r) ||
        !int(r[0]) ||
        r[0] < 0 ||
        r[0] > 3 ||
        !int(r[1]) ||
        (r[0] < 2 ? r.length !== n + 3 || !r.slice(2).every(int) : r.length !== 2),
    )
  )
    return false;
  return x.drawn.every(
    (d) =>
      Array.isArray(d) &&
      int(d[0]) &&
      Array.isArray(d[1]) &&
      d[1].length % 3 === 0 &&
      d[1].every(int) &&
      (d[2] === null || (Array.isArray(d[2]) && d[2].length === d[1].length / 3 && d[2].every(int))),
  );
}
const wiresOk = (w) =>
  Array.isArray(w) &&
  w.every(
    (x) =>
      Array.isArray(x) &&
      text(x[0]) &&
      Array.isArray(x[1]) &&
      x[1].every(
        (p) => Array.isArray(p) && p.length === 4 && p.every((v) => typeof v === 'number' && Number.isFinite(v)),
      ),
  );

/**
 * A step file (rulecad.steps/1, from cad plot) as a link or a page carries it: what playback needs, in whole numbers.
 * A very long drawing's blocks and points are merged and thinned to stay small: motion only, the drawing itself is not moved.
 * @param {object} steps @param {{ maxBlocks?: number, maxPoints?: number }} [options] @returns {object} @throws an Error naming what's wrong
 */
export function compactSteps(steps, { maxBlocks = 4000, maxPoints = 8000 } = {}) {
  if (!steps || steps.format !== 'rulecad.steps/1' || !Array.isArray(steps.blocks) || !Array.isArray(steps.axes))
    throw new Error('this is not a step file (format rulecad.steps/1, from cad plot)');
  const names = steps.axes.map((a) => a.name),
    spu = steps.axes.map((a) => a.stepsPerUnit),
    n = names.length;
  if (
    !names.every((x) => typeof x === 'string') ||
    !spu.every((x) => x > 0) ||
    !Array.isArray(steps.start) ||
    steps.start.length !== n
  )
    throw new Error('this step file has no axes this page can read');
  const row = (b) =>
    b.type === 'pen'
      ? [b.state === 'down' ? 3 : 2, Math.round(b.dwell * 1000)]
      : [b.kind === 'draw' ? 1 : 0, Math.round(b.time * 1000), b.stroke ?? -1, ...b.steps.map(Math.round)];
  let b = steps.blocks.map(row);
  while (b.length > maxBlocks) {
    // neighbouring moves of one kind on one stroke merged, two at a time, until it's few enough
    const out = [];
    for (let i = 0; i < b.length; i++) {
      const x = b[i],
        y = b[i + 1];
      if (y && x[0] < 2 && y[0] === x[0] && y[2] === x[2]) {
        out.push([x[0], x[1] + y[1], x[2], ...x.slice(3).map((s, k) => s + y[3 + k])]);
        i++;
      } else out.push(x);
    }
    if (out.length === b.length) break; // only pen changes left
    b = out;
  }
  const drawn = (steps.drawn || []).map((d) => [d.stroke ?? -1, d.points, d.error]);
  let count = drawn.reduce((t, d) => t + d[1].length, 0),
    keep = 1;
  while (count / keep > maxPoints) keep++;
  return {
    ...(steps.drawing ? { name: String(steps.drawing).slice(0, LIMITS.text) } : {}),
    ...(steps.machine ? { machine: String(steps.machine).slice(0, LIMITS.text) } : {}),
    names,
    spu,
    start: steps.start,
    b,
    drawn: drawn.map(([stroke, points, error]) => {
      const at = points.map((_, i) => i).filter((i) => i === 0 || i === points.length - 1 || i % keep === 0);
      return [
        stroke,
        at.flatMap((i) => points[i].map((v) => Math.round(v * 100))),
        error ? at.map((i) => Math.round(error[i] * 1000)) : null,
      ];
    }),
  };
}

// Placed shapes -> one model ({ q, p, t, parts }), each copy its own part.
export function expand(m) {
  const { shapes, place, ...meta } = m;
  if (!Array.isArray(shapes) || !Array.isArray(place)) throw new Error('no model in the link');
  if (shapes.length > LIMITS.shapes || place.length > LIMITS.places) throw new Error('model too big for a link');
  // each place a row: which shape, its 12 numbers, perhaps a name (read before the rows are counted or taken apart)
  if (
    place.some(
      (r) =>
        !Array.isArray(r) ||
        !Number.isInteger(r[0]) ||
        r[0] < 0 ||
        r[0] >= shapes.length ||
        r.length < 13 ||
        r.length > 14 ||
        (r[13] != null && typeof r[13] !== 'string'),
    )
  )
    throw new Error('broken placement: each copy must name one of the shapes, then give 12 numbers');
  for (const sh of shapes) {
    const e = problems(sh);
    if (e.length) throw new Error(e[0]);
  }
  // (counted before any copy is made: a few placements of a big shape would otherwise be built in full, then refused)
  let count = 0;
  for (const [i] of place) {
    count += (shapes[i]?.t.length || 0) / 3;
    if (count > LIMITS.triangles) throw new Error('model too big for a link');
  }
  const list = place.map(([i, ...rest], n) => {
    const sh = shapes[i],
      t = rest.slice(0, 12);
    if (!sh || t.length !== 12 || t.some((x) => !Number.isFinite(x))) throw new Error('broken placement');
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
  return { ...meta, ...fromParts(list) };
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

// Triangles in mm: [[[x,y,z] ×3], …], all of them or one part's ([name, role, label, first, count]).
/** The model's triangles, or one part's. @param {Model} m @param {any[]} [part] @returns {Triangle[]} */
export function triangles(m, part) {
  const v = (i) => [m.p[3 * i] * m.q, m.p[3 * i + 1] * m.q, m.p[3 * i + 2] * m.q],
    out = [];
  const [from, to] = part ? [part[3] * 3, (part[3] + part[4]) * 3] : [0, m.t.length];
  for (let i = from; i < to; i += 3) out.push([v(m.t[i]), v(m.t[i + 1]), v(m.t[i + 2])]);
  return out;
}

// The model's parts, always at least one: [[name, role, label, first, count]]
export const partsOf = (m) =>
  m.parts?.length ? m.parts.filter((x) => x[1] !== 'pose') : [['body', 'part', m.title || 'model', 0, m.t.length / 3]];
// The shapes parts take only in poses (role "pose"), with their places: [{ k, part }]
/** @param {Model} m @returns {{ k: number, part: any[] }[]} */
export const posesOf = (m) => (m.parts || []).map((part, k) => ({ k, part })).filter((x) => x.part[1] === 'pose');

// ---------- motion ----------
// Joints between items, so a page (or a tool) can move them: an assembly's hinges, rails and ball joints.
//   motion: { items: [[name, …12?]], joints: [joint], poses: { name: { joint: value } }, pose?, part: [item per place], sequence?: { period, names: [joint], q: [values per frame] } (a gait, played),
//             allow?: [[place, place]], swap?: { pose: [[place, place]] } }
//   An item with 12 numbers sits there (a 3 × 4 transform by rows, as in place); one without is placed by the joint
//   whose child it is. part[n] is the item place n moves with (-1: it never moves); allow pairs may overlap (press fits).
//   swap: in a pose, each part (its place) is drawn as another (a "pose" part's place): the shape it takes there.
//   joint: { id, type, parent (item, -1 the world), child (item), a (the parent's anchor, 12 numbers, in its own
//   frame), b (the child's anchor), dofs: [[min, max, value]], label?, follow?: [joint id, ratio, offset],
//   path?: [[x, y, z], …], cone? }. At value 0 the child's anchor lies on the parent's: same place, same axes.
//   Types and their dofs (angles in degrees, distances in mm, along and about the anchor's z axis):
//     fixed []; revolute [angle]; prismatic [distance]; cylindrical [angle, distance]; ball [x, y, z] (turned about x,
//     then y, then z; cone: how far z may tip, in degrees); path [distance along path, a polyline in the parent's anchor
//     frame, the child's z along it]
export const DOFS = {
  fixed: [],
  revolute: ['angle'],
  prismatic: ['distance'],
  cylindrical: ['angle', 'distance'],
  ball: ['angle', 'angle', 'angle'],
  path: ['distance'],
};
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
// A frame from where it is, its z axis and the way its x axis points (default: along x, or y if z is along x)
/** @param {number[]} at @param {number[]} [axis] @param {number[]} [ref] @returns {number[]} */
export function frame(at, axis = [0, 0, 1], ref) {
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
/** @type {(points: number[][]) => number} */
export const pathLength = (points) =>
  points.slice(1).reduce((t, b, i) => t + Math.hypot(b[0] - points[i][0], b[1] - points[i][1], b[2] - points[i][2]), 0);
// What a joint does at its values: the child's anchor, in the parent's anchor frame
/** @param {{ id: string, type: string, path?: number[][] }} j @param {number[]} v @returns {number[]} */
export function jointMatrix(j, v) {
  switch (j.type) {
    case 'fixed':
      return [...I3];
    case 'revolute':
      return rz(v[0]);
    case 'prismatic':
      return tz(v[0]);
    case 'cylindrical':
      return mul(tz(v[1]), rz(v[0]));
    case 'ball':
      return turn(v);
    case 'path':
      return along(j.path, v[0]);
    default:
      throw new Error(`joint ${j.id}: no joint type "${j.type}" (${Object.keys(DOFS).join(', ')})`);
  }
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

// ---------- files ----------
// cap@0.6.0.stl; with what was picked, if not everything: staggered-cap-2-4.3mf
export const filename = (m, ext, picked = '') =>
  `${[
    String(m.src || m.title || 'model')
      .split('/')
      .pop(),
    m.set && m.set.replace(/,/g, '-'),
    picked,
  ]
    .filter(Boolean)
    .join('-')
    .replace(/[^\w@.=-]+/g, '-')}.${ext}`;

// A fab zip's name as JLCPCB's upload takes it: letters, digits, _ and - before .zip, and none of the words it refuses
// (eval, copy, convert, confirm). So module@0.7.1-fab.zip is saved as module-v0_7_1-fab.zip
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
const chosen = (m, keep) =>
  partsOf(m).filter((x, i) => (keep ? (typeof keep === 'function' ? keep(x, i) : keep.has(i)) : x[1] !== 'reference'));

// Binary STL (mm): the parts picked, as one mesh, each part mended (mesh) as for 3MF.
// fromSTL(bytes) -> triangles [[[x, y, z] ×3], …] from an STL file, binary or text (ASCII). Units are as the file has
// them (millimetres, by convention). Throws on anything that isn't an STL.
/** @param {ArrayBuffer | Uint8Array} bytes binary or text STL @returns {Triangle[]} */
export function fromSTL(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const count = u8.byteLength >= 84 ? view.getUint32(80, true) : -1;
  if (count >= 0 && 84 + count * 50 === u8.byteLength) {
    // binary: a header, a count, then 50 bytes a triangle
    if (count > LIMITS.triangles)
      throw new Error(`${count} triangles: more than a link can hold (${LIMITS.triangles})`);
    const tris = [];
    for (let i = 0, o = 84; i < count; i++, o += 50)
      tris.push([0, 1, 2].map((v) => [0, 1, 2].map((k) => view.getFloat32(o + 12 + v * 12 + k * 4, true))));
    if (tris.some((t) => t.some((p) => p.some((c) => !Number.isFinite(c)))))
      throw new Error('this STL file is damaged: some of its corners are not numbers');
    return tris;
  }
  const text = new TextDecoder().decode(u8);
  if (!/^\s*solid\b/i.test(text) || !/\bvertex\b/i.test(text)) throw new Error("this isn't an STL file"); // (keywords in any case: some exporters write SOLID, VERTEX)
  const v = [...text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)].map((m) => [
    Number(m[1]),
    Number(m[2]),
    Number(m[3]),
  ]);
  if (v.length % 3 || v.some((p) => p.some((c) => !Number.isFinite(c)))) throw new Error('this STL file is damaged');
  if (v.length / 3 > LIMITS.triangles)
    throw new Error(`${v.length / 3} triangles: more than a link can hold (${LIMITS.triangles})`);
  return Array.from({ length: v.length / 3 }, (_, i) => v.slice(i * 3, i * 3 + 3));
}

// generator: the name the file says made it (rulecad by default)
/** A binary STL of the printed parts (or those kept). @param {Model} m @param {Set<number> | ((part: any[], index: number) => boolean)} [keep] the parts to write: their places in partsOf(m), or a test of each @param {{ generator?: string }} [options] @returns {Uint8Array} */
export function stl(m, keep, { generator = 'rulecad' } = {}) {
  const picked = chosen(m, keep),
    work = { budget: 2e6 + 100 * picked.reduce((n, x) => n + x[4], 0) }; // one mend budget for the file
  const tris = picked.flatMap((x) => {
      const { verts, tris: t } = mesh(triangles(m, x), work);
      return t.map((ids) => ids.map((i) => verts[i]));
    }),
    buf = new ArrayBuffer(84 + 50 * tris.length),
    dv = new DataView(buf);
  const head = `${generator} ${m.src || m.title || ''}`.slice(0, 80);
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

// The printed thing a part belongs to: key-1-1.cap.legend -> key-1-1.cap, case.body -> case; a single object's parts
// (cap, legend, pillar) are all one thing
export const thingOf = (name) => {
  const bits = String(name).split('.');
  return bits.length > 2 ? bits.slice(0, -1).join('.') : bits.length > 1 ? bits[0] : '';
};

// 3MF of the parts picked, in Bambu Studio's layout (bambu3mf): one object per printed thing, its parts on their AMS
// slots (parts' sixth field; slot 1 without one).
/** A 3MF in Bambu Studio's layout, each part on its filament slot. @param {Model} m @param {Set<number> | ((part: any[], index: number) => boolean)} [keep] the parts to write: their places in partsOf(m), or a test of each @param {{ generator?: string }} [options] @returns {Promise<Uint8Array>} */
export async function threemf(m, keep, { generator = 'rulecad' } = {}) {
  const things = new Map();
  for (const x of chosen(m, keep)) {
    const id = thingOf(x[0]);
    if (!things.has(id)) things.set(id, []);
    things
      .get(id)
      .push({ name: id ? x[0].split('.').pop() : x[2] || x[0], triangles: triangles(m, x), slot: x[5] || 1 });
  }
  return bambu3mf(
    [...things].map(([id, parts]) => ({ name: id || m.title || 'model', parts })),
    { title: m.title, generator },
  );
}

// ---------- Bambu Studio's 3MF ----------
// A 3MF in Bambu Studio's own project layout, so it opens as objects made of parts, each part already on its filament
// (AMS slot):
//   3D/3dmodel.model           one object per printed thing (a keycap), its components the parts' meshes
//   3D/Objects/object_N.model  that object's meshes, one per part (cap, legend, breakaway supports)
//   Metadata/model_settings.config   each object's parts with their names and extruder; the objects on plate 1
// Other slicers read the same file as plain objects with components. The layout was copied from a project Bambu Studio
// 01.09 saved itself (BambuStudio --assemble … --export-3mf), and checked by loading ours back the same way: one object
// per keycap, its parts and their filaments come through. The file names its generator (rulecad by default), not Bambu Studio: a file
// that claims to be a Bambu project but has no printer settings makes Bambu Studio 01.09 crash. There are no project
// settings in it at all, so opening it never touches your printer, process or filament settings; the parts' AMS slots
// map onto the filaments you have loaded. Works the same in a browser and in Node.
//   await bambu3mf([{ name, parts: [{ name, triangles, slot }] }], { centre }) -> Uint8Array (a zip)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (x) => String(Number(x.toFixed(5)));
// A part's extruder as the settings file holds it: its filament slot, a whole number (1 without one), never the text it
// came as (a slot of '2"/><metadata …' once wrote markup of a link's choosing into the slicer project)
const extruder = (slot) => {
  const s = Number(slot || 1);
  if (!slotOk(s)) throw new Error(`${SLOT_PROBLEM} (not ${JSON.stringify(slot).slice(0, 40)})`);
  return String(s);
};

// triangles -> { verts, tris }: corners within a micron merged, zero-area triangles (three corners in a line) dropped,
// and the part closed. JSCAD's booleans leave T-junctions (a corner of one face in the middle of a neighbour's edge) and
// lose the odd sliver face, so a part's faces don't join up: Bambu Studio says "manifold = no", splits it into fragments
// and its repair can fill a legend's letters with sheets. So a triangle with a loose corner lying along its open edge is
// split there, one corner at a time until none is left, and any pinhole still open (a loop of open edges less than a
// millimetre round) is closed with a fan. Each part comes out as one closed body per piece (a keycap; each letter).
// work: a mend budget shared by the parts of one file ({ budget }, spent as it goes), so a file of many parts cannot
// spend a budget for each (stl, threemf and bambu3mf pass one); on its own a part gets a budget sized from it.
/** @param {Triangle[]} tris @param {{ budget: number }} [work] @returns {{ verts: number[][], tris: number[][] }} */
export function mesh(tris, work) {
  const MERGE = 1e-3,
    verts = [],
    index = new Map(),
    out = [];
  const key = (v) => v.map((c) => Math.round(c / MERGE)).join(',');
  const at = (v) => {
    // the same corner as one already seen within MERGE (it may sit across a rounding boundary)
    const g = v.map((c) => Math.round(c / MERGE));
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          for (const i of index.get(`${g[0] + dx},${g[1] + dy},${g[2] + dz}`) || [])
            if (Math.hypot(verts[i][0] - v[0], verts[i][1] - v[1], verts[i][2] - v[2]) < MERGE) return i;
        }
    const k = key(v);
    if (!index.has(k)) index.set(k, []);
    index.get(k).push(verts.length);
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
  for (let pass = 0; pass < 50; pass++) {
    const edges = new Set();
    for (const [a, b, c] of out) edges.add(`${a},${b}`).add(`${b},${c}`).add(`${c},${a}`);
    const isOpen = (a, b) => !edges.has(`${b},${a}`),
      loose = new Set();
    for (const [a, b, c] of out)
      for (const [x, y] of [
        [a, b],
        [b, c],
        [c, a],
      ])
        if (isOpen(x, y)) loose.add(x).add(y);
    if (!loose.size) break;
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
  for (const [a, b, c] of kept) edges.add(`${a},${b}`).add(`${b},${c}`).add(`${c},${a}`);
  const next = new Map();
  for (const k of edges) {
    const [a, b] = k.split(',').map(Number);
    if (!edges.has(`${b},${a}`)) next.set(a, b);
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

const meshXml = ({ verts, tris }) =>
  `<mesh><vertices>${verts.map((v) => `<vertex x="${num(v[0])}" y="${num(v[1])}" z="${num(v[2])}"/>`).join('')}</vertices>` +
  `<triangles>${tris.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('')}</triangles></mesh>`;

const uuid = (n, kind) =>
  `${kind.toString(16).padStart(4, '0')}${(n & 0xffff).toString(16).padStart(4, '0')}-81cb-4c03-9d28-80fed5dfa1dc`;
const IDENTITY = '1 0 0 0 1 0 0 0 1 0 0 0',
  IDENTITY4 = '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1';
const NS =
  'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"';

/** @param {{ name: string, parts: { name: string, triangles: Triangle[], slot?: number }[] }[]} objects @param {{ centre?: [number, number], generator?: string, date?: string, title?: string }} [options] @returns {Promise<Uint8Array>} a .3mf (a zip) */
export async function bambu3mf(objects, { centre = [128, 128], generator = 'rulecad', date, title } = {}) {
  const files = {},
    rels = [],
    resources = [],
    build = [],
    settings = [],
    instances = [];
  const work = {
    budget: 2e6 + 100 * objects.reduce((n, o) => n + o.parts.reduce((k, p) => k + p.triangles.length, 0), 0),
  }; // one mend budget for the file
  let id = 0;
  objects.forEach((o, n) => {
    const path = `/3D/Objects/object_${n + 1}.model`,
      parts = o.parts.map((p) => ({ ...p, id: ++id }));
    files[path.slice(1)] =
      `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" ${NS}>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n` +
      parts
        .map(
          (p) =>
            `  <object id="${p.id}" p:UUID="${uuid(p.id, 1)}" type="model">${meshXml(mesh(p.triangles, work))}</object>\n`,
        )
        .join('') +
      ' </resources>\n <build/>\n</model>\n';
    rels.push(
      `<Relationship Target="${path}" Id="rel-${n + 1}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>`,
    );
    const parent = 100000 + n + 1;
    resources.push(
      `  <object id="${parent}" p:UUID="${uuid(n + 1, 0)}" type="model">\n   <components>\n` +
        parts
          .map(
            (p) =>
              `    <component p:path="${path}" objectid="${p.id}" p:UUID="${uuid(p.id, 2)}" transform="${IDENTITY}"/>\n`,
          )
          .join('') +
        '   </components>\n  </object>\n',
    );
    build.push(
      `  <item objectid="${parent}" p:UUID="${uuid(n + 1, 3)}" transform="1 0 0 0 1 0 0 0 1 ${centre[0]} ${centre[1]} 0" printable="1"/>\n`,
    );
    settings.push(
      `  <object id="${parent}">\n    <metadata key="name" value="${esc(o.name)}"/>\n    <metadata key="extruder" value="${extruder(parts[0]?.slot)}"/>\n` +
        parts
          .map(
            (p) =>
              `    <part id="${p.id}" subtype="normal_part">\n      <metadata key="name" value="${esc(p.name)}"/>\n      <metadata key="matrix" value="${IDENTITY4}"/>\n      <metadata key="extruder" value="${extruder(p.slot)}"/>\n    </part>\n`,
          )
          .join('') +
        '  </object>\n',
    );
    instances.push(
      `    <model_instance>\n      <metadata key="object_id" value="${parent}"/>\n      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="${n + 1}"/>\n    </model_instance>\n`,
    );
  });
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n',
    today = date || new Date().toISOString().slice(0, 10); // date: '2026-10-14' for a reproducible file
  return zip([
    [
      '[Content_Types].xml',
      `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n</Types>\n`,
    ],
    [
      '_rels/.rels',
      `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>\n`,
    ],
    [
      '3D/_rels/3dmodel.model.rels',
      `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n ${rels.join('\n ')}\n</Relationships>\n`,
    ],
    [
      '3D/3dmodel.model',
      `${xml}<model unit="millimeter" xml:lang="en-US" ${NS}>\n <metadata name="Application">${esc(generator)}</metadata>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <metadata name="Title">${esc(title || objects[0]?.name || 'model')}</metadata>\n <metadata name="CreationDate">${today}</metadata>\n <resources>\n${resources.join('')} </resources>\n <build p:UUID="${uuid(0, 4)}">\n${build.join('')} </build>\n</model>\n`,
    ],
    [
      'Metadata/model_settings.config',
      `${xml}<config>\n${settings.join('')}  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value=""/>\n    <metadata key="locked" value="false"/>\n${instances.join('')}  </plate>\n</config>\n`,
    ],
    ...Object.entries(files),
  ]);
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/**
 * A ZIP file, each file deflated with the browser's (or Node's) own CompressionStream: no library needed.
 * @param {[string, string][]} entries [name, text] pairs
 * @returns {Promise<Uint8Array>}
 */
export async function zip(entries) {
  const enc = new TextEncoder(),
    parts = [],
    dir = [];
  let offset = 0;
  for (const [name, text] of entries) {
    const n = enc.encode(name),
      raw = enc.encode(text),
      crc = crc32(raw),
      d = await pipe(raw, new CompressionStream('deflate-raw'));
    const local = new DataView(new ArrayBuffer(30));
    [
      [0, 0x04034b50, 4],
      [4, 20, 2],
      [8, 8, 2],
      [14, crc, 4],
      [18, d.length, 4],
      [22, raw.length, 4],
      [26, n.length, 2],
    ].forEach(([o, v, s]) => (s === 4 ? local.setUint32(o, v, true) : local.setUint16(o, v, true)));
    const central = new DataView(new ArrayBuffer(46));
    [
      [0, 0x02014b50, 4],
      [4, 20, 2],
      [6, 20, 2],
      [10, 8, 2],
      [16, crc, 4],
      [20, d.length, 4],
      [24, raw.length, 4],
      [28, n.length, 2],
      [42, offset, 4],
    ].forEach(([o, v, s]) => (s === 4 ? central.setUint32(o, v, true) : central.setUint16(o, v, true)));
    parts.push(new Uint8Array(local.buffer), n, d);
    dir.push(new Uint8Array(central.buffer), n);
    offset += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0),
    end = new DataView(new ArrayBuffer(22));
  [
    [0, 0x06054b50, 4],
    [8, entries.length, 2],
    [10, entries.length, 2],
    [12, size, 4],
    [16, offset, 4],
  ].forEach(([o, v, s]) => (s === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true)));
  const all = [...parts, ...dir, new Uint8Array(end.buffer)],
    out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let at = 0;
  for (const b of all) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}
