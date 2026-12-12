// Model links: a printable model in a URL fragment. The fragment never reaches the web
// host, so a public page can open private designs. Data only, never code. Runs in browsers and Node 22.13 or later.
//
//   https://<host>/#m=1.<base64url(deflate-raw(JSON))>[&get=stl|3mf]
//   JSON: { q, p, t, parts?, title?, version?, src?, set?, material?, orientation?, sheet?, views?, fab?, motion?, task?,
//           steps?, wires?, show?, rules?, build? }
//     Every field is described once, in the table LINK below (the checks and their messages come from it), and this
//     list is held to it by test/schema.test.mjs. A field the table doesn't have opens with a warning and is left out.
//     title, version, src, set, material, orientation: text (the design's name, version, where it came from, its rule
//     set, its material, how it lies on the bed). rules: [[label, value, unit?]], the rules card; sheet: rows of up
//     to 9 text cells, the rules sheet.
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
/** @typedef {{ q?: number, p?: number[], t?: number[], parts?: any[], title?: string, version?: string, src?: string, set?: string, material?: string, orientation?: string, sheet?: string[][], views?: [string, string][], fab?: { name: string, zip: string }[], motion?: any, task?: any, steps?: any, wires?: any[], show?: 'built', rules?: [string, any, string?][], build?: any, shapes?: any[], place?: any[] }} Model */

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
  const found = inspect(model).findings,
    bad = found.find((f) => f.level === 'fail');
  if (bad) throw new Error(bad.text);
  // (a field the page doesn't read would be left out when the link is opened: the link would not be what was made)
  const extra = found.find((f) => f.level === 'warn');
  if (extra)
    throw new Error(
      `a link can't carry ${extra.values.path}: it is not one of a link's fields, so the page would leave it out (the fields are listed in @rulecad/model-link)`,
    );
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

/**
 * A link token back to a model, checked: damaged, newer or oversized links are refused, with a message naming the field
 * (check() gives the same as findings). A field a link doesn't have is left out, not refused, so links made by a newer
 * cad still open: give options.warnings, a list, for a warning about each (findings, level 'warn').
 * @param {string} token @param {{ warnings?: any[] }} [options] @returns {Promise<Model>}
 */
export async function decode(token, { warnings } = {}) {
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
  const { findings: found, unknown, model: made } = inspect(model),
    bad = found.find((f) => f.level === 'fail');
  if (bad) throw new Error(bad.text);
  // what the page doesn't read is left out, so nothing in the model it gets went unchecked
  for (const [, holder, key] of unknown) {
    if (Array.isArray(holder)) holder.length = Math.min(holder.length, key);
    else {
      delete holder[key];
      // (a placed-shapes link's own q, p, t or parts are not what spread() made in their place: those stay)
      if (holder === model && !(made !== model && SPREAD.includes(key))) delete made[key];
    }
  }
  for (const f of found) if (f.level === 'warn') warnings?.push(f);
  return made;
}

// A filament slot: one of the printer's filament feeders, numbered from 1 (Bambu's AMS units hold 4 each, 16 at most)
const SLOTS = 16;
const slotOk = (s) => Number.isInteger(s) && s >= 1 && s <= SLOTS;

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

// ---------- the link's fields, in one table ----------
// Every field a link may hold is described once, in LINK below (and PLACED, for the placed-shapes form): its kind, its
// limits, the shape of its entries and whether it may be missing. readNode() reads a link against the table and gives the
// first thing wrong in each field, with where it is (values.path, such as 'motion.joints[3].dofs'), so encode(),
// decode() and check() all say the same. A field the table doesn't have is not refused, since links made by a newer
// cad must still open here: it is named in a warning and left out of the model decode() gives, so nothing the page
// reads went unchecked. test/schema.test.mjs holds the header comment's field list and the Model typedef to this table.
//
// A node: { is, ...options }. Kinds:
//   text (a string of at most LIMITS.text characters, or max), num (a finite number: min, above, max), int (a whole
//   number: min, max), one (one of values), list (of: the entries' node; length, least, most), tuple (items, by place:
//   opt() marks one that may be missing; rest: the node for entries after them, else extras are unknown), obj (fields:
//   a name ending in ? may be missing or null; open: other fields are plain data, else unknown), map (any names, each
//   value of: of), any (the first of nodes that fits), all (every one of nodes), data (plain data: text, numbers,
//   booleans, null, lists and objects of those, nested at most 8 deep).
// Options on any node: test(value, cx) for what the kinds can't say (one field against another), returning '' or
// what's wrong ({ at: the path below this node, why, says? }, or a string); why, the words when the node doesn't fit;
// says, the message for anything wrong at or under it, with {path} where the path goes.
const S = {
  text: (o) => ({ is: 'text', ...o }),
  num: (o) => ({ is: 'num', ...o }),
  int: (o) => ({ is: 'int', ...o }),
  one: (values, o) => ({ is: 'one', values, ...o }),
  list: (of, o) => ({ is: 'list', of, ...o }),
  tuple: (items, o) => ({ is: 'tuple', items, ...o }),
  obj: (fields, o) => ({ is: 'obj', fields, ...o }),
  map: (of, o) => ({ is: 'map', of, ...o }),
  any: (nodes, o) => ({ is: 'any', nodes, ...o }),
  all: (nodes, o) => ({ is: 'all', nodes, ...o }),
  data: (o) => ({ is: 'data', ...o }),
};
const numbers = (n) => `${n} number${n === 1 ? '' : 's'}`;
const opt = (node) => ({ ...node, optional: true });
const INT = 2 ** 31;
const nums = (length, why) => S.list(S.num(), { length, why });
const xyz = nums(3, 'must be three numbers: x, y and z');
const frame12 = nums(12, 'must be 12 numbers: a 3 × 4 transform, by rows');
const whole = S.int({ min: -INT + 1, max: INT - 1 });
const SLOT_PROBLEM = `a part's filament slot must be a whole number from 1 to ${SLOTS}`;
const slotNode = S.int({ min: 1, max: SLOTS, says: `${SLOT_PROBLEM} (at {path})` });
const MODEL_GONE = 'no model in the link';

// The model itself: q, the grid (mm); p, the corners as whole multiples of q; t, the triangles as corners' indices
const core = {
  q: S.num({ above: 0, says: 'bad grid size: {path} must be a number above 0' }),
  p: S.list(null, {
    says: 'broken model data: {path} {why}',
    test: (p, cx) => {
      if (p.length % 3) return 'must hold three numbers for each corner';
      if (p.length / 3 > LIMITS.vertices)
        return { why: '', says: `model too big for a link: more than ${LIMITS.vertices} corners` };
      const far = LIMITS.size / cx.up[cx.up.length - 1].q;
      for (let i = 0; i < p.length; i++) {
        if (!Number.isInteger(p[i])) return { at: [i], why: 'must be a whole number' };
        if (Math.abs(p[i]) > far)
          return {
            at: [i],
            says: `a corner is more than ${LIMITS.size / 1000} m from the origin: too far for a link (at {path})`,
          };
      }
      return '';
    },
  }),
  t: S.list(null, {
    says: 'broken model data: {path} {why}',
    test: (t, cx) => {
      if (t.length % 3) return 'must hold three corners for each triangle';
      if (t.length / 3 > LIMITS.triangles)
        return { why: '', says: `model too big for a link: more than ${LIMITS.triangles} triangles` };
      const n = cx.up[cx.up.length - 1].p.length / 3;
      for (let i = 0; i < t.length; i++)
        if (!Number.isInteger(t[i]) || t[i] < 0 || t[i] >= n)
          return { at: [i], why: `must be the number of one of the ${n} corners (0 to ${n - 1})` };
      return '';
    },
  }),
};

// parts: [[name, role, label, first, count, slot?]], runs of triangles in t. Parts may share triangles, but all of them
// together are held to the link's limit, and the list to an assembly's limit on places: a short list each naming
// every triangle, or a long list of empty parts, made the file writers write (and mend) for nothing.
const partsNode = S.list(
  S.tuple([S.text(), S.text(), opt(S.text()), S.int({ min: 0 }), S.int({ min: 0 }), opt(slotNode)], {
    why: 'must be a part: its name, role, label, first triangle and count',
    test: (x, cx) =>
      x[3] + x[4] > cx.root.t.length / 3
        ? { at: [4], why: `runs past the model's last triangle (${cx.root.t.length / 3})` }
        : '',
  }),
  {
    test: (list) =>
      list.length > LIMITS.places || list.reduce((n, x) => n + x[4], 0) > LIMITS.triangles
        ? {
            why: '',
            says: `model too big for a link: its parts name more than ${LIMITS.triangles} triangles, or are more than ${LIMITS.places}`,
          }
        : '',
  },
);

// The rules card: [[label, value, unit?]], each label text, each value text or a number, each unit text if given
const RULES_PROBLEM =
  'broken rules card at {path}: each of its lines must be a name, a value and (if it has one) a unit';

// ---------- motion ----------
// Joints between items, so a page (or a tool) can move them: an assembly's hinges, rails and ball joints.
//   motion: { items: [[name, …12?]], joints: [joint], poses: { name: { joint: value } }, pose?, part: [item per place],
//             sequence?: { period, names: [joint], q: [values per frame], kind? } (a gait, played), allow?: [[place, place]],
//             swap?: { pose: [[place, place]] } }
//   An item with 12 numbers sits there (a 3 × 4 transform by rows, as in place); one without is placed by the joint
//   whose child it is. part[n] is the item place n moves with (-1: it never moves); allow pairs may overlap (press fits).
//   pose: the pose the page opens in. swap: in a pose, each part (its place) is drawn as another (a "pose" part's
//   place): the shape it takes there.
//   joint: { id, type, parent (item, -1 the world), child (item), a (the parent's anchor, 12 numbers, in its own
//   frame), b (the child's anchor), dofs: [[min, max, value]], label?, follow?: [joint id, ratio, offset],
//   path?: [[x, y, z], …], cone?, step? (a slider's step) }. At value 0 the child's anchor lies on the parent's.
//   Types and their dofs: see DOFS.
const items = (cx) => cx.root.motion.items.length;
const placeNode = S.int({
  min: 0,
  test: (i, cx) => (i < cx.places ? '' : `must be a place from 0 to ${cx.places - 1}`),
});
const pair = S.tuple([placeNode, placeNode], { why: 'must be two places' });
const poseName = (n, cx) =>
  cx.root.motion.poses && Object.hasOwn(cx.root.motion.poses, n) ? '' : "must name one of the motion's poses";
const jointId = (n, cx) =>
  cx.root.motion.joints.some((j) => j.id === n) ? '' : "must name one of the motion's joints";
const joint = S.obj(
  {
    id: S.text(),
    type: S.text({
      test: (type) =>
        Object.hasOwn(DOFS, type) ? '' : `must be one of the joint types: ${Object.keys(DOFS).join(', ')}`,
    }),
    parent: S.int({ min: -1 }),
    child: S.int({ min: 0 }),
    a: frame12,
    b: frame12,
    dofs: S.list(nums(3, 'must be three numbers: the least, the most and the value')),
    'label?': S.text(),
    'follow?': S.tuple([S.text(), opt(S.num()), opt(S.num())], { why: 'must be a joint, a ratio and an offset' }),
    'path?': S.list(xyz, { least: 2, most: LIMITS.places }),
    'cone?': S.num(),
    'step?': S.num(),
  },
  {
    why: 'must be a joint: its id, type, parent, child, anchors and values',
    test: (j, cx) => {
      const n = items(cx);
      if (j.parent >= n)
        return { at: ['parent'], why: `must be one of the ${n} items (0 to ${n - 1}), or -1, the world` };
      if (j.child >= n) return { at: ['child'], why: `must be one of the ${n} items (0 to ${n - 1})` };
      const k = DOFS[j.type].length;
      if (j.dofs.length !== k)
        return { at: ['dofs'], why: `must be ${k} [least, most, value] for a ${j.type} joint, not ${j.dofs.length}` };
      if (j.type === 'path' && j.path == null) return { at: ['path'], why: 'is missing: a path joint needs its path' };
      return '';
    },
  },
);
const motionNode = S.obj(
  {
    items: S.list(S.tuple([S.text()], { rest: S.num() }), {
      most: LIMITS.places,
      test: (list) => {
        const k = list.findIndex((x) => x.length !== 1 && x.length !== 13);
        return k < 0 ? '' : { at: [k], why: 'must be a name alone, or a name and 12 numbers' };
      },
    }),
    joints: S.list(joint, { most: LIMITS.places }),
    'poses?': S.map(S.map(S.any([S.num(), S.list(S.num())], { why: 'must be a number, or a list of numbers' }))),
    'pose?': S.text({ test: poseName }),
    part: S.list(
      S.int({
        min: -1,
        test: (i, cx) => (i < items(cx) ? '' : `must be one of the ${items(cx)} items, or -1 (it never moves)`),
      }),
      {
        test: (list, cx) =>
          list.length === cx.places ? '' : `must name an item for each of the ${cx.places} places, not ${list.length}`,
      },
    ),
    'allow?': S.list(pair),
    'swap?': S.map(S.list(pair), {
      test: (swap, cx) => {
        const k = Object.keys(swap).find((n) => poseName(n, cx));
        return k == null ? '' : { at: [k], why: "must be one of the motion's poses" };
      },
    }),
    'sequence?': S.obj({
      'kind?': S.text(), // (what the sequence is: 'gait', in links from earlier versions of cad)
      names: S.list(S.text({ test: jointId })),
      q: S.list(S.list(S.num()), {
        most: LIMITS.places,
        test: (q, cx) => {
          const n = cx.up[cx.up.length - 1].names.length,
            k = q.findIndex((row) => row.length !== n);
          return k < 0 ? '' : { at: [k], why: `must be ${numbers(n)}, one for each joint named` };
        },
      }),
      period: S.num({ above: 0 }),
    }),
  },
  { why: 'must be the motion: its items, joints and the item each place moves with' },
);

// ---------- a machine's link ----------
//   task: { tool, item, point: [x, y, z], plane: { at, u, v, n, width, height }, elbow?, speed?, accuracy?, deflection?,
//           terms?: [[joint index in the chain, name, degrees, kind]], loads?: [{ item (index), at: [x, y, z], mass } |
//           { joint, value }], gravity?: [x, y, z], torque?: [{ joint, available }], heat?: { motor, case, softening } }:
//     the tool's anchor as chainFromMotion takes it (@rulecad/robots), the plane the pen moves on, and what the margins
//     read at each pose: error terms (degrees) carried to the tool, masses carried beyond each joint, what each motor gives.
//   steps: a step file from cad plot, cut down by compactSteps: { name?, machine?, names, spu, start, b, drawn }.
//     b: blocks, [kind, milliseconds, stroke, …axis steps]; kind 0 travel, 1 draw, 2 pen up, 3 pen down (those last two
//     are only [kind, milliseconds]). drawn: lines, [stroke, [x, y, z, …] in 0.01 mm, [predicted error in microns, per
//     point] | null], stroke matching a block's.
//   wires: [[id, [[item (index, -1 fixed), x, y, z], …]]], routes drawn faint, moving with their items; never parts.
//   build: the build page's content, read as text and numbers (the shopping list, plates, wiring, steps, settings).
//   show (optional): 'built', an assembly shown as the thing built: its references drawn solid, as its parts are.
const taskNode = S.obj({
  tool: S.text(),
  item: S.text(),
  point: xyz,
  plane: S.obj({
    at: xyz,
    u: xyz,
    v: xyz,
    n: xyz,
    width: S.num({ above: 0 }),
    height: S.num({ above: 0 }),
  }),
  'elbow?': S.one(['left', 'right']),
  'speed?': S.num(),
  'accuracy?': S.num(),
  'deflection?': S.num(),
  'terms?': S.list(S.tuple([S.int(), S.text(), S.num(), S.text()]), {
    why: 'must be a list of [joint, name, degrees, kind]',
  }),
  'loads?': S.list(
    S.any([S.obj({ joint: S.text(), value: S.num() }), S.obj({ item: S.int(), at: xyz, mass: S.num() })], {
      why: 'must be a load: { item, at, mass }, or { joint, value }',
    }),
  ),
  'gravity?': xyz,
  'torque?': S.list(S.obj({ joint: S.text(), available: S.num() })),
  'heat?': S.obj({ motor: S.text(), case: S.num(), softening: S.num() }),
});
const stepsNode = S.obj(
  {
    'name?': S.text(),
    'machine?': S.text(),
    names: S.list(S.text()),
    spu: S.list(S.num()),
    start: S.list(S.num()),
    b: S.list(S.tuple([S.int({ min: 0, max: 3 }), whole], { rest: whole })),
    drawn: S.list(
      S.tuple(
        [
          whole,
          S.list(whole),
          S.any([S.one([null]), S.list(whole)], { why: 'must be a list of whole numbers, or null' }),
        ],
        {
          why: 'must be a line: its stroke, its points and their errors (or null)',
          test: (d) =>
            d[1].length % 3
              ? { at: [1], why: 'must hold three numbers for each point' }
              : d[2] && d[2].length !== d[1].length / 3
                ? { at: [2], why: `must be ${numbers(d[1].length / 3)}, one for each point` }
                : '',
        },
      ),
    ),
  },
  {
    test: (x) => {
      const n = x.names.length;
      if (x.spu.length !== n) return { at: ['spu'], why: `must be ${numbers(n)}, one for each axis` };
      if (x.start.length !== n) return { at: ['start'], why: `must be ${numbers(n)}, one for each axis` };
      const k = x.b.findIndex((r) => r.length !== (r[0] < 2 ? n + 3 : 2));
      return k < 0
        ? ''
        : {
            at: ['b', k],
            why: x.b[k][0] < 2 ? `must be a kind, a time, a stroke and ${n} axis steps` : 'must be a kind and a time',
          };
    },
  },
);
const wiresNode = S.list(S.tuple([S.text(), S.list(nums(4, 'must be four numbers: an item, then x, y and z'))]), {
  why: 'must be a list of [id, points]',
});

// The build page's known sections, by the shape the page reads them in: a list is [item], an object { field }, a
// field ending in ? may be missing (or null). 'obj' is any object, 'num' a number, 'text' text, 'cell' what a table
// cell shows (text, a number, true or false, or nothing). Only what the page takes apart is held here: the rest is
// written as text, so it is data (no unknown fields inside a section). A section may instead be { error } (what cad
// couldn't make), or null.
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
const section = (spec) =>
  spec === 'text'
    ? S.text()
    : spec === 'num'
      ? S.num()
      : spec === 'cell'
        ? S.any([S.one([null]), S.text(), S.num(), S.one([true, false])])
        : spec === 'obj'
          ? S.obj({}, { open: true })
          : Array.isArray(spec)
            ? S.list(section(spec[0]))
            : S.obj(Object.fromEntries(Object.entries(spec).map(([k, s]) => [k, section(s)])), { open: true });
const buildNode = S.all(
  [
    S.data({
      says: `broken build page at {path}: it holds something other than text and numbers, or a piece of text longer than a link may hold (${LIMITS.text} characters)`,
    }),
    S.obj(
      Object.fromEntries(
        Object.entries(BUILD_SECTIONS).map(([k, spec]) => [
          `${k}?`,
          S.any([S.obj({ error: S.text() }, { open: true }), section(spec)], {
            says: `broken build page: its part "${BUILD_TITLES[k]}" is not in the form the page reads, at {path} (the link may be damaged, or made by another version of cad)`,
          }),
        ]),
      ),
    ),
  ],
  { why: 'must be the build page, its parts by name' },
);

// The fields of a link, top to bottom in the order they are checked; FIELD_NAMES are what the page calls them, for a
// message that says where the trouble is.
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
  shapes: 'shapes',
  place: 'placement',
};
const META = {
  'title?': S.text(),
  'version?': S.text(),
  'src?': S.text(),
  'set?': S.text(),
  'material?': S.text(),
  'orientation?': S.text(),
  'sheet?': S.list(S.list(S.text(), { most: 9 }), { most: LIMITS.sheet }),
  'views?': S.list(
    S.tuple([S.text(), S.text({ max: LIMITS.viewSize })], { why: 'must be a view: a name and a drawing' }),
    {
      most: LIMITS.views,
    },
  ),
  'fab?': S.list(
    S.obj(
      {
        name: S.text({
          test: (n) =>
            /^[\w@.+-]{1,200}\.zip$/.test(n) ? '' : "must be a zip file's name, letters, digits and . _ - @ +",
        }),
        zip: S.text({
          max: LIMITS.fabSize,
          test: (z) =>
            !/^[A-Za-z0-9+/]*={0,2}$/.test(z)
              ? "must be the zip's bytes, in base64"
              : fabZipOk(z)
                ? ''
                : {
                    says: "the link's fab file at {path} is not a board's zip (Gerbers, drill files, parts list and placement): the link may be damaged, or was not made by rulecad",
                  },
        }),
      },
      { why: 'must be a fab file: a name and a zip' },
    ),
    { most: LIMITS.fab },
  ),
  'motion?': motionNode,
  'task?': taskNode,
  'steps?': stepsNode,
  'wires?': wiresNode,
  'show?': S.one(['built']),
  'rules?': S.list(S.tuple([S.text(), S.any([S.text(), S.num()]), opt(S.text())]), {
    most: LIMITS.sheet,
    says: RULES_PROBLEM,
  }),
  'build?': buildNode,
};
// A link: the model, its parts, then everything else
const LINK = S.obj({ ...core, 'parts?': partsNode, ...META }, { why: MODEL_GONE });
const CORE = S.obj({ ...core, 'parts?': partsNode }, { skip: true });
// A placed shape: { role?, label?, slot?, q, p, t }, and a place: [shape, a, b, c, d, e, f, g, h, i, j, k, l, name?]
const SHAPE = S.obj({ 'role?': S.text(), 'label?': S.text(), 'slot?': slotNode, ...core });
const PLACE_ROW = S.tuple(
  [
    S.int({
      min: 0,
      test: (i, cx) => (i < cx.root.shapes.length ? '' : `must be one of the ${cx.root.shapes.length} shapes`),
    }),
    ...Array.from({ length: 12 }, () => S.num()),
    opt(S.text()),
  ],
  { says: 'broken placement at {path}: each copy must name one of the shapes, then give 12 numbers' },
);
// The placed-shapes form, before decode() expands it: its shapes and places in place of q, p, t and parts. Copies are
// counted before any is made: a few placements of a big shape would otherwise be built in full, then refused.
const PLACED = S.obj(
  {
    shapes: S.list(SHAPE, { most: LIMITS.shapes, says: 'model too big for a link: more than {most} shapes' }),
    place: S.list(PLACE_ROW, {
      most: LIMITS.places,
      test: (place, cx) => {
        let count = 0;
        for (const [i] of place) count += cx.root.shapes[i].t.length / 3;
        return count > LIMITS.triangles
          ? { why: '', says: `model too big for a link: its copies hold more than ${LIMITS.triangles} triangles` }
          : '';
      },
    }),
    ...META,
  },
  { why: MODEL_GONE },
);
/** The names of a link's fields, from the table (the header comment and the Model typedef are held to it). @type {string[]} */
export const FIELDS = [...new Set([...Object.keys(LINK.fields), ...Object.keys(PLACED.fields)])].map((k) =>
  k.replace(/\?$/, ''),
);

// a path as text: motion.joints[3].dofs
const pathText = (path) =>
  path
    .map((k, i) =>
      typeof k === 'number'
        ? `[${k}]`
        : /^[A-Za-z_$][\w$]*$/.test(k)
          ? `${i ? '.' : ''}${k}`
          : `[${JSON.stringify(k.length > 40 ? `${k.slice(0, 40)}…` : k)}]`,
    )
    .join('');
const kindOf = (v) =>
  v === null
    ? 'nothing'
    : Array.isArray(v)
      ? 'a list'
      : typeof v === 'object'
        ? 'a group of fields'
        : typeof v === 'string'
          ? 'text'
          : typeof v === 'number'
            ? 'a number'
            : typeof v;
const plainKind = (v) => v === null || ['boolean', 'number', 'string'].includes(typeof v);

// How each kind of node reads a value: null when it fits, else what's wrong (from fault(why, extra)).
const KINDS = {
  text: (v, node, fault) =>
    typeof v !== 'string'
      ? fault(`must be text, not ${kindOf(v)}`)
      : v.length <= (node.max ?? LIMITS.text)
        ? null
        : node.max
          ? fault(`is ${v.length} characters long, more than a link may hold (${node.max})`)
          : fault('', { long: v.length }),
  num: (v, node, fault) =>
    typeof v !== 'number' || !Number.isFinite(v)
      ? fault(`must be a number, not ${kindOf(v)}`)
      : node.above != null && !(v > node.above)
        ? fault(`must be more than ${node.above}`)
        : null,
  int: (v, { min, max }, fault) =>
    Number.isInteger(v) && !(min != null && v < min) && !(max != null && v > max)
      ? null
      : fault(
          min != null && max != null
            ? `must be a whole number from ${min} to ${max}`
            : min != null
              ? `must be a whole number, ${min} or more`
              : 'must be a whole number',
        ),
  one: (v, node, fault) =>
    node.values.includes(v) ? null : fault(`must be ${node.values.map((x) => JSON.stringify(x)).join(' or ')}`),
  list(v, node, fault, path, cx) {
    if (!Array.isArray(v)) return fault(node.why || `must be a list, not ${kindOf(v)}`);
    if (node.length != null && v.length !== node.length)
      return fault(node.why || `must hold ${node.length} entries, not ${v.length}`);
    if (node.least != null && v.length < node.least) return fault(`must hold ${node.least} entries or more`);
    if (node.most != null && v.length > node.most)
      return fault(`holds ${v.length} entries, more than a link may hold (${node.most})`, {
        says: node.says?.replace('{most}', node.most),
      });
    return node.of ? walkAll(v, v.keys(), () => node.of, path, cx) : null;
  },
  tuple(v, node, fault, path, cx) {
    const least = node.items.findLastIndex((x) => !x.optional) + 1;
    if (!Array.isArray(v) || v.length < least) return fault(node.why || `must be a list of ${least} or more`);
    const bad = walkAll(v, node.items.keys(), (i) => node.items[i], path, cx);
    if (bad || v.length <= node.items.length) return bad;
    if (node.rest) return walkAll(v, range(node.items.length, v.length), () => node.rest, path, cx);
    unknownAt(cx, [...path, node.items.length], v, node.items.length);
    return null;
  },
  obj(v, node, fault, path, cx) {
    if (!v || typeof v !== 'object' || Array.isArray(v))
      return fault(node.why || `must be a group of fields, not ${kindOf(v)}`);
    cx.up.push(v);
    const bad = objFields(v, node, fault, path, cx) || objOthers(v, node, fault, path, cx);
    cx.up.pop();
    return bad;
  },
  map(v, node, fault, path, cx) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return fault(`must be a group of fields, not ${kindOf(v)}`);
    cx.up.push(v);
    let bad = null;
    for (const k of Object.keys(v)) {
      path.push(k);
      bad = k.length > LIMITS.text ? fault('', { long: k.length }) : readNode(v[k], node.of, path, cx);
      path.pop();
      if (bad) break;
    }
    cx.up.pop();
    return bad;
  },
  any(v, node, fault, path, cx) {
    const seen = cx.unknown.length;
    let bad = null;
    for (const n of node.nodes) {
      bad = readNode(v, n, path, cx);
      if (!bad) return null;
      cx.unknown.length = seen; // (what a node that didn't fit noted is not the link's)
    }
    // the last kind tried says what's wrong, unless the node has words of its own
    return node.why ? fault(node.why) : bad;
  },
  all(v, node, fault, path, cx) {
    for (const n of node.nodes) {
      const bad = readNode(v, n, path, cx);
      if (bad) return bad;
    }
    return null;
  },
  data: (v, node, fault, path) => dataFault(v, path),
};
// An object's own fields, in the table's order: the first fault
function objFields(v, node, fault, path, cx) {
  for (const [name, field] of Object.entries(node.fields)) {
    const optional = name.endsWith('?'),
      k = optional ? name.slice(0, -1) : name;
    path.push(k);
    const bad = v[k] == null ? (optional ? null : fault('is missing')) : readNode(v[k], field, path, cx);
    path.pop();
    if (bad) return bad;
  }
  return null;
}
// Whether k is one of fields' names: as the link spells it, so 'title' is, and 'title?' (the table's own spelling of an
// optional field) is not: a link's 'title?' is a field the table doesn't have, unknown like any other
const known = (fields, k) => !k.endsWith('?') && (Object.hasOwn(fields, k) || Object.hasOwn(fields, `${k}?`));
// At most this many unknown fields are each named in a warning; one more says how many others there are. (A crafted
// link's long list of rows, each with an extra entry, would otherwise make a warning for every row: millions of them,
// from a link of a few kilobytes.)
const WARNED = 20;
// Notes holder[key] as unknown, at path: every one is left out, the first WARNED + 1 keep their path for the warnings
function unknownAt(cx, path, holder, key) {
  cx.unknown.push([cx.unknown.length <= WARNED ? [...path] : null, holder, key]);
}
// An object's other fields: data in an open one, else noted as unknown (unless skip: another walk reads them)
function objOthers(v, node, fault, path, cx) {
  if (node.skip) return null;
  for (const k of Object.keys(v)) {
    if (known(node.fields, k) || v[k] === undefined) continue;
    path.push(k);
    const bad = k.length > LIMITS.text ? fault('', { long: k.length }) : node.open ? dataFault(v[k], path) : null;
    if (!bad && !node.open) unknownAt(cx, path, v, k);
    path.pop();
    if (bad) return bad;
  }
  return null;
}

// Reads v against node. Returns null when it fits, else what's wrong: { path, why, says?, long? } (long: a piece of
// text's length, over LIMITS.text). path is the walk's own, pushed and popped, so a long list isn't paid for in copies;
// a fault copies it. cx: { root (the link), places (how many parts it has), up (the objects and lists above), unknown
// (where to note what the table doesn't have: [path, holder, key]) }.
function readNode(v, node, path, cx) {
  const fault = (why, extra) => ({ path: [...path], why, ...extra });
  let bad = KINDS[node.is](v, node, fault, path, cx);
  if (!bad && node.test) {
    const r = node.test(v, cx);
    if (r)
      bad = typeof r === 'string' ? fault(r) : { path: [...path, ...(r.at || [])], why: r.why ?? '', says: r.says };
  }
  if (bad && node.says && bad.says == null && !bad.long) bad.says = node.says;
  return bad;
}
const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);
// Each of v's entries (by index) against its node, with the list on cx.up; the first fault, or null
function walkAll(v, keys, nodeOf, path, cx) {
  cx.up.push(v);
  let bad = null;
  for (const i of keys) {
    const node = nodeOf(i);
    if (v[i] == null && node.optional) continue;
    path.push(i);
    bad = readNode(v[i], node, path, cx);
    path.pop();
    if (bad) break;
  }
  cx.up.pop();
  return bad;
}
// Only data: text in bounds, finite numbers, booleans, null, and lists or plain objects of those, at most 8 deep and
// not too many: read without recursion, so a deeply nested link can't overflow the stack
function dataFault(v, path) {
  const stack = [[v, [], 0]];
  while (stack.length) {
    const [x, at, depth] = stack.pop(),
      fault = (why, extra) => ({ path: [...path, ...at], why, ...extra });
    if (typeof x === 'string') {
      if (x.length > LIMITS.text) return fault('', { long: x.length });
    } else if (x === null || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x))) continue;
    else if (typeof x !== 'object') return fault(`must be data: text, numbers, true or false, not ${kindOf(x)}`);
    else if (depth > 8) return fault('holds lists and groups more than 8 deep');
    else if (Array.isArray(x) ? x.length > LIMITS.places * 4 : Object.keys(x).length > 200)
      return fault('holds more entries than a link may hold');
    else
      for (const [k, y] of Object.entries(x)) {
        if (k.length > LIMITS.text) return fault('', { long: k.length });
        if (!plainKind(y) || typeof y === 'string')
          stack.push([y, [...at, Array.isArray(x) ? Number(k) : k], depth + 1]);
        else if (typeof y === 'number' && !Number.isFinite(y))
          return { path: [...path, ...at, Array.isArray(x) ? Number(k) : k], why: 'must be a finite number' };
      }
  }
  return null;
}

// A fault in words, for a person opening the link
function message(bad) {
  const where = pathText(bad.path),
    top = bad.path[0],
    name = FIELD_NAMES[top] || top;
  if (bad.long)
    return `a piece of text in the link's ${name} is ${bad.long} characters long, more than a link may hold (${LIMITS.text}), at ${where}: the link may be damaged, or was not made by rulecad`;
  if (bad.says) return bad.says.replace('{path}', where).replace('{why}', bad.why);
  if (!bad.path.length) return bad.why;
  if (top === 'p' || top === 't' || top === 'q' || bad.why === MODEL_GONE) return `${MODEL_GONE}: ${where} ${bad.why}`;
  return `broken ${name}: ${where} ${bad.why}`;
}

// A link read against the table: { findings, unknown, model }. findings: each field's first fault (level 'fail'), then a
// warning for each thing the table doesn't have; unknown: where those are ([path, holder, key]); model: the link's own
// model, or for the placed-shapes form what spread() makes of it (its shapes and places checked first: everything
// after reads them). A fault in the model itself (q, p, t, parts, or shapes and places) is the only finding: the rest
// can't be read without it.
function inspect(m) {
  const cx = { root: m, places: 1, up: [], unknown: [] },
    placed = Array.isArray(m?.shapes),
    node = placed ? PLACED : LINK,
    first = placed ? ['shapes', 'place'] : ['q', 'p', 't', 'parts'],
    gone = (bad) => ({ findings: [finding(bad)], unknown: [], model: m });
  if (!m || typeof m !== 'object' || Array.isArray(m)) return gone({ path: [], why: MODEL_GONE });
  let bad = readNode(m, S.obj(pickFields(node.fields, first), { skip: true }), [], cx);
  if (bad) return gone(bad);
  const model = placed ? spread(m) : m;
  // (what spread() made is held to the link's limits too: its corners, its parts)
  if (placed && (bad = readNode(model, CORE, [], { ...cx, root: model, unknown: [] }))) return gone(bad);
  cx.places = placed ? m.place.length : (m.parts?.length ?? 1);
  const fails = [];
  cx.up.push(m);
  for (const [name, field] of Object.entries(node.fields)) {
    const k = name.replace(/\?$/, '');
    if (first.includes(k) || m[k] == null) continue;
    if ((bad = readNode(m[k], field, [k], cx))) fails.push(finding(bad));
  }
  cx.up.pop();
  for (const k of Object.keys(m))
    if (!known(node.fields, k) && m[k] !== undefined) unknownAt(cx, [k.length > 40 ? `${k.slice(0, 40)}…` : k], m, k);
  const more = cx.unknown.length - WARNED,
    warnings = cx.unknown.slice(0, more > 1 ? WARNED : WARNED + 1).map(([path]) => ({
      level: 'warn',
      text: `this link holds a field this page doesn't read, at ${pathText(path)}: it is left out (the link may have been made by a newer version of cad)`,
      code: 'link.data',
      values: { path: pathText(path) },
    }));
  if (more > 1)
    warnings.push({
      level: 'warn',
      text: `this link holds ${more} more fields this page doesn't read, the first at ${pathText(cx.unknown[WARNED][0])}: they are left out (the link may have been made by a newer version of cad)`,
      code: 'link.data',
      values: { path: pathText(cx.unknown[WARNED][0]), more },
    });
  return { findings: [...fails, ...warnings], unknown: cx.unknown, model };
}
const pickFields = (fields, names) =>
  Object.fromEntries(Object.entries(fields).filter(([k]) => names.includes(k.replace(/\?$/, ''))));
const finding = (bad) => ({
  level: 'fail',
  text: message(bad),
  code: 'link.data',
  values: { path: pathText(bad.path) },
});

/**
 * What's wrong with a model's data, as findings (the kit's one result shape): the first fault in each field
 * ({ level: 'fail', text, code: 'link.data', values: { path } }, path naming the field, such as
 * 'motion.joints[3].dofs'), then a warning for each field a link doesn't have (level 'warn': decode() leaves those out,
 * encode() refuses them). Empty when it's sound. Takes a model or its placed-shapes form.
 * @param {any} m @returns {{ level: 'fail' | 'warn', text: string, code: string, values: { path: string } }[]}
 */
export function check(m) {
  return inspect(m).findings;
}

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

// Placed shapes -> one model ({ q, p, t, parts }), each copy its own part. Checked as decode() checks it.
/** @param {any} m the placed-shapes form, { shapes, place, … } @returns {Model} @throws an Error saying what is wrong */
export function expand(m) {
  if (!Array.isArray(m?.shapes)) throw new Error(`${MODEL_GONE}: shapes must be a list`);
  const bad = readNode(m, S.obj(pickFields(PLACED.fields, ['shapes', 'place']), { skip: true }), [], {
    root: m,
    places: 1,
    up: [],
    unknown: [],
  });
  if (bad) throw new Error(message(bad));
  return spread(m);
}
// (the copies made, once the shapes and places are known to be sound; SPREAD: the fields it makes)
const SPREAD = ['q', 'p', 't', 'parts'];
function spread(m) {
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
//   motion: { items: [[name, …12?]], joints: [joint], poses: { name: { joint: value } }, pose?, part: [item per place], sequence?: { period, names: [joint], q: [values per frame], kind? } (a gait, played),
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
  return stlFile(
    chosen(m, keep).map((x) => triangles(m, x)),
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
      const { verts, tris: t } = mesh(p, work);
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
    { title: m.title, generator, ...(m.material ? { material: m.material } : {}) },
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
// that claims to be a Bambu project but has no printer settings makes Bambu Studio 01.09 crash. Its only project setting
// is the filament type of each slot (below), and only where the design names its material: no printer, process or
// other filament setting, so the parts' AMS slots map onto the filaments you have loaded. Works the same in a browser
// and in Node.
// Each object sits on the plate (bedPlaces below): its lowest point at z = 0 and, on its own, its middle (the middle of
// the box round it, seen from above) at the bed's centre, wherever it was drawn: a part drawn from its corner once hung
// off the plate. Several objects keep their places as drawn, the whole group centred, when none overlaps another seen
// from above and they fit the bed (a plate laid out by cad plates, the jigs); otherwise they go side by side in rows,
// gap apart, and a set that can't fit one bed is refused. The design's material, where it is given, is written as the
// model's metadata (rulecad:material) and as the filament type of each slot in Metadata/project_settings.config, so a
// slicer can name it.
//   await bambu3mf([{ name, parts: [{ name, triangles, slot }] }], { bed, material }) -> Uint8Array (a zip)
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
// rulecad's own metadata (the design's material): a 3MF names any metadata of its own in a namespace it declares
const NS_RULECAD = 'xmlns:rulecad="https://github.com/JoniBach/rulecad/3mf/2026"';
const NS =
  'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"';

// The box round an object's triangles ({ lo, hi }), or null for an object with none
function boxOf(parts) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const p of parts)
    for (const t of p.triangles)
      for (const v of t)
        for (let k = 0; k < 3; k++) {
          if (v[k] < lo[k]) lo[k] = v[k];
          if (v[k] > hi[k]) hi[k] = v[k];
        }
  return lo.every(Number.isFinite) && hi.every(Number.isFinite) ? { lo, hi } : null;
}
const mm1 = (x) => String(Math.round(x * 10) / 10);
// Two boxes overlap seen from above (touching is not overlapping)
const overlaps = (a, b) =>
  a.lo[0] < b.hi[0] - 1e-6 && b.lo[0] < a.hi[0] - 1e-6 && a.lo[1] < b.hi[1] - 1e-6 && b.lo[1] < a.hi[1] - 1e-6;

// Rows on the bed, deepest first, each object gap from the next: [x, y] of each box's low corner, the rows from y = 0,
// or null when they don't fit the bed
function rows(boxes, bed, gap) {
  const size = (b) => [b.hi[0] - b.lo[0], b.hi[1] - b.lo[1]],
    order = boxes.map((b, i) => i).sort((i, j) => size(boxes[j])[1] - size(boxes[i])[1] || i - j),
    at = [];
  let x = 0,
    y = 0,
    depth = 0;
  for (const i of order) {
    const [w, d] = size(boxes[i]);
    if (x > 0 && x + w > bed[0] + 1e-6) [x, y, depth] = [0, y + depth + gap, 0];
    if (x + w > bed[0] + 1e-6 || y + d > bed[1] + 1e-6) return null;
    at[i] = [x, y];
    x += w + gap;
    depth = Math.max(depth, d);
  }
  return at;
}

// Where each object goes on the bed: the shift [x, y, z] of its build item. Each stands on the bed (its lowest point at
// z = 0). One object: its middle seen from above at the bed's centre (one larger than the bed is centred all the same:
// cad check says it doesn't fit). Several: kept as drawn, the group centred, when none overlaps another seen from
// above and the group fits the bed; else in rows (rows above), the rows centred; refused when even rows don't fit.
function bedPlaces(objects, { bed, centre, gap }) {
  const boxes = objects.map((o) => boxOf(o.parts)),
    real = boxes.map((b, i) => [b, i]).filter(([b]) => b),
    out = boxes.map(() => [centre[0], centre[1], 0]);
  const centred = (list, lowAt) => {
    // lowAt(box, i): where the box's low corner goes, the group then moved so the middle of the whole is at the centre
    const lo = [Infinity, Infinity],
      hi = [-Infinity, -Infinity];
    for (const [b, i] of list) {
      const [x, y] = lowAt(b, i);
      lo[0] = Math.min(lo[0], x);
      lo[1] = Math.min(lo[1], y);
      hi[0] = Math.max(hi[0], x + b.hi[0] - b.lo[0]);
      hi[1] = Math.max(hi[1], y + b.hi[1] - b.lo[1]);
    }
    const shift = [centre[0] - (lo[0] + hi[0]) / 2, centre[1] - (lo[1] + hi[1]) / 2];
    for (const [b, i] of list) {
      const [x, y] = lowAt(b, i);
      out[i] = [x + shift[0] - b.lo[0], y + shift[1] - b.lo[1], -b.lo[2]];
    }
    return out;
  };
  if (real.length <= 1) return centred(real, (b) => [b.lo[0], b.lo[1]]);
  const span = [0, 1].map((k) => Math.max(...real.map(([b]) => b.hi[k])) - Math.min(...real.map(([b]) => b.lo[k])));
  const apart = real.every(([a], n) => real.slice(n + 1).every(([b]) => !overlaps(a, b)));
  if (apart && span[0] <= bed[0] + 1e-6 && span[1] <= bed[1] + 1e-6) return centred(real, (b) => [b.lo[0], b.lo[1]]);
  const at = rows(
    real.map(([b]) => b),
    bed,
    gap,
  );
  if (!at)
    throw new Error(
      `these ${real.length} objects don't fit side by side on one ${mm1(bed[0])} × ${mm1(bed[1])} mm bed, ${mm1(gap)} mm apart: export fewer at once, or put them on plates (cad plates)`,
    );
  return centred(real, (b, i) => at[real.findIndex(([, j]) => j === i)]);
}
const bedOf = (bed) => {
  const b = Array.isArray(bed) ? bed.slice(0, 2).map(Number) : [Number(bed), Number(bed)];
  if (!b.every((x) => Number.isFinite(x) && x > 0))
    throw new Error(`bambu3mf: the bed is a size in mm above 0, or [x, y] (not ${JSON.stringify(bed)})`);
  return b;
};
// The design's material as the file names it: text, cut short (PETG, "PLA Basic"); the filament type the letters,
// figures, + and - it starts with, in capitals (PETG, PLA, PETG-CF), or '' when it starts with none
const materialText = (m) => (m == null ? '' : String(m).trim().slice(0, 60));
const filamentType = (m) => (materialText(m).match(/^[A-Za-z0-9+-]+/)?.[0] || '').toUpperCase();

/** @param {{ name: string, parts: { name: string, triangles: Triangle[], slot?: number }[] }[]} objects @param {{ bed?: number | [number, number], centre?: [number, number], gap?: number, material?: string, generator?: string, date?: string, title?: string }} [options] bed: the bed's size in mm (256, Bambu Lab's X1 and P1); centre: where on it the objects are centred (its middle); gap: mm between objects laid side by side (5); material: the design's material (PETG), written as metadata and each slot's filament type @returns {Promise<Uint8Array>} a .3mf (a zip) */
export async function bambu3mf(
  objects,
  { bed = 256, centre, gap = 5, material, generator = 'rulecad', date, title } = {},
) {
  const size = bedOf(bed),
    mid = centre == null ? [size[0] / 2, size[1] / 2] : Array.isArray(centre) ? centre.map(Number) : [];
  if (mid.length !== 2 || !mid.every(Number.isFinite))
    throw new Error(`bambu3mf: the centre is [x, y] in mm (not ${JSON.stringify(centre)})`);
  if (!(Number.isFinite(Number(gap)) && Number(gap) >= 0))
    throw new Error(`bambu3mf: the gap is a distance in mm, 0 or more (not ${JSON.stringify(gap)})`);
  const places = bedPlaces(objects, { bed: size, centre: mid, gap: Number(gap) }),
    named = materialText(material);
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
      `  <item objectid="${parent}" p:UUID="${uuid(n + 1, 3)}" transform="1 0 0 0 1 0 0 0 1 ${places[n].map(num).join(' ')}" printable="1"/>\n`,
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
  // the filament slots the parts use, 1 up to the highest: each the design's material
  const slotsUsed = Math.max(1, ...objects.flatMap((o) => o.parts.map((p) => Number(extruder(p.slot)))));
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
      `${xml}<model unit="millimeter" xml:lang="en-US" ${NS}${named ? ` ${NS_RULECAD}` : ''}>\n <metadata name="Application">${esc(generator)}</metadata>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <metadata name="Title">${esc(title || objects[0]?.name || 'model')}</metadata>\n <metadata name="CreationDate">${today}</metadata>\n${named ? ` <metadata name="rulecad:material">${esc(named)}</metadata>\n` : ''} <resources>\n${resources.join('')} </resources>\n <build p:UUID="${uuid(0, 4)}">\n${build.join('')} </build>\n</model>\n`,
    ],
    [
      'Metadata/model_settings.config',
      `${xml}<config>\n${settings.join('')}  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value=""/>\n    <metadata key="locked" value="false"/>\n${instances.join('')}  </plate>\n</config>\n`,
    ],
    ...(filamentType(named)
      ? [
          [
            'Metadata/project_settings.config',
            `${JSON.stringify({ filament_type: Array.from({ length: slotsUsed }, () => filamentType(named)) }, null, 4)}\n`,
          ],
        ]
      : []),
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
