// Meshes from elsewhere (an STL or 3MF from the internet, a maker's CAD export): read them, measure them, and compare a
// design with them. Everything works on triangles, [[x, y, z] × 3], in millimetres. No dependencies but node's zlib.
//   readMesh(file) -> triangles
//   profiles(tris, axis) -> the stretches along an axis where the cross-section stays the same, each with its outline
//   spans(tris, axis, at) -> where a line along an axis is inside the solid
//   slabLevels(tris, lo, hi, step) -> heights whose sections together cover what lies between z lo and hi
//   align(moving, fixed) -> the turn and shift that best lays moving over fixed
//   deviation(from, to) -> how far points on one surface are from the other, signed (+ outside, - inside)
import fs from '#fs';
import path from '#path';
import zlib from '#zlib';
import { constants as bufferLimits } from '#buffer';
import { dot, sub } from './helpers.mjs';

export const AXES = ['x', 'y', 'z'];
export const axisOf = (a) => {
  const i = AXES.indexOf(String(a).toLowerCase());
  if (i < 0) throw new Error(`axis is x, y or z, not "${a}"`);
  return i;
};
// The two other axes of a cross-section, in order: across, then up (z when it can be)
export const planeAxes = (axis) => (axis === 2 ? [0, 1] : axis === 1 ? [0, 2] : [1, 2]);

// ---- reading ----

export function readMesh(file) {
  let buf;
  try {
    buf = fs.readFileSync(file);
  } catch (e) {
    // (what Node can't read at once is said as what it is: its own words name neither the file nor a way on)
    const why =
      e.code === 'ERR_FS_FILE_TOO_LARGE'
        ? 'more than 2 GB, the most cad reads of a file'
        : e.code === 'EISDIR'
          ? 'a folder, not an STL or 3MF file'
          : null;
    if (!why) throw e;
    throw new Error(`${path.basename(file)}: ${why}`, { cause: e });
  }
  // (what is wrong with the file is said with its name, as `cad measure a.3mf b.stl` reads two)
  const named = (read) => {
    try {
      return read(buf);
    } catch (e) {
      throw new Error(`${path.basename(file)}: ${e.message}`, { cause: e });
    }
  };
  if (/\.3mf$/i.test(file)) return named(read3mf);
  if (/\.stl$/i.test(file)) return named(readStl);
  throw new Error(`${file}: an STL or 3MF, please (export STEP files from a CAD program as STL first)`);
}

// What cad reads from a file it did not make (an STL or 3MF from the internet): past these, the file is refused with
// the limit named, rather than left to fill memory. Two million triangles is about 660 MB as cad holds them, and more
// than a detailed print-ready model has; a 3MF that places its objects more than a hundred thousand times is made to
// hurt, not to print; 512 MB is what its zip may unpack to; 16 is how deep a 3MF's objects may sit inside each other
// (a deeper one, or one that holds itself, is refused rather than read with its deeper parts left out); 64 MB is the
// most `cad clone` downloads or reads for a board or one of its parts' models (KiCad's largest are a few MB); text is
// the longest text Node holds (a little under 512 MB of characters): a 3MF's model file or a text STL past it is
// refused in cad's words, since Node's own ("Cannot create a string longer than 0x1fffffe8 characters") name nothing.
export const MESH_LIMITS = {
  triangles: 2_000_000,
  places: 100_000,
  unzipped: 512 * 1024 * 1024,
  depth: 16,
  download: 64 * 1024 * 1024,
  text: bufferLimits.MAX_STRING_LENGTH,
};
// A file's bytes as text, refused if they are more than Node holds as one text (what: the file, for the message)
function asText(buf, what, longest = MESH_LIMITS.text) {
  if (buf.length > longest)
    throw new Error(`${what} is more than ${Math.floor(longest / (1024 * 1024))} MB of text, the most cad reads`);
  return buf.toString('utf8');
}
const grouped = (n) => n.toLocaleString('en-GB');
// A name out of a file from elsewhere, fit to say in a message: a damaged or hostile file can hold anything there, so
// a character that is not print (one that could move a terminal's cursor, say) is shown as "?", and a long name is cut.
const sayable = (name) => {
  const s = String(name).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '?');
  return s.length > 80 ? `${s.slice(0, 80)}...` : s;
};
const finite = (v) => v.length === 3 && v.every(Number.isFinite);

// readStl(buf, { triangles, text }) -> triangles; refuses a corner that is not three numbers, and a file past a limit
export function readStl(buf, { triangles: most = MESH_LIMITS.triangles, text: longest = MESH_LIMITS.text } = {}) {
  const n = buf.length >= 84 ? buf.readUInt32LE(80) : -1;
  // binary: exactly its triangles' size, or with fewer bytes of padding after them than one more would take, as some
  // programs write it (@rulecad/model-link's fromSTL reads it the same way). A text STL never comes near this: its
  // characters read as a count are over a hundred million triangles
  const extra = buf.length - (84 + n * 50);
  if (n >= 0 && (extra === 0 || (n > 0 && extra > 0 && extra < 50))) {
    if (n > most) throw new Error(`the STL has ${grouped(n)} triangles, more than the ${grouped(most)} cad reads`);
    const tris = [];
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12,
        v = (k) => [buf.readFloatLE(o + k * 12), buf.readFloatLE(o + k * 12 + 4), buf.readFloatLE(o + k * 12 + 8)];
      const t = [v(0), v(1), v(2)],
        bad = t.findIndex((c) => !finite(c));
      if (bad >= 0) throw new Error(`not an STL: corner ${bad + 1} of triangle ${i + 1} is not three numbers`);
      tris.push(t);
    }
    return tris;
  }
  const pts = [];
  for (const m of asText(buf, 'the STL', longest).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) {
    const p = [+m[1], +m[2], +m[3]];
    if (!finite(p)) {
      const k = pts.length;
      throw new Error(
        `not an STL: corner ${(k % 3) + 1} (triangle ${Math.floor(k / 3) + 1}) is "${m.slice(1).join(' ')}", not three numbers`,
      );
    }
    if (pts.push(p) > most * 3) throw new Error(`the STL has more than the ${grouped(most)} triangles cad reads`);
  }
  if (!pts.length || pts.length % 3) throw new Error('not an STL: no triangles found');
  const tris = [];
  for (let i = 0; i < pts.length; i += 3) tris.push([pts[i], pts[i + 1], pts[i + 2]]);
  return tris;
}

// A zip's files by name (stored or deflated), from its central directory. What it unpacks, all entries together, may
// come to `max` bytes (512 MB): a zip made to unpack far past its size is refused, not unpacked into memory. Every
// place and size the file gives is held against its length before it is read: one that points past the end is a
// damaged zip file, said with the entry, not Node's own "out of range".
export function unzip(buf, { max = MESH_LIMITS.unzipped } = {}) {
  const files = {},
    tooBig = () => new Error(`the zip unpacks to more than ${max / (1024 * 1024)} MB, the most cad reads`);
  let [count, p] = zipList(buf),
    left = max;
  for (let i = 0; i < count; i++) {
    const { name, entry, method, data, next } = zipEntry(buf, p, i);
    let file = null;
    if (method === 8)
      try {
        // (one byte more than is left, so that an entry that fills the rest exactly is told from one that runs over)
        file = zlib.inflateRawSync(data, { maxOutputLength: left + 1 });
      } catch (err) {
        if (err.code === 'ERR_BUFFER_TOO_LARGE') throw tooBig();
        if (/^Z_/.test(err.code || '')) throw damagedZip(`${entry} doesn't unpack (${err.message})`);
        throw err;
      }
    else if (method === 0) file = data;
    if (file && (left -= file.length) < 0) throw tooBig();
    files[name] = file;
    p = next;
  }
  return files;
}
const damagedZip = (what) => new Error(`a damaged zip file: ${what}`);
// Whether the `len` bytes at `at` are all in the file (a place past what a number holds exactly is not)
const inZip = (buf, at, len) => Number.isSafeInteger(at) && at >= 0 && at + len <= buf.length;

// How many files a zip lists and where its list (the central directory) starts: [count, place], from the record at
// the zip's end, or from the Zip64 record before it when the file is written with 64-bit numbers
function zipList(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  let count = buf.readUInt16LE(e + 10),
    p = buf.readUInt32LE(e + 16);
  if (p === 0xffffffff && e >= 20 && buf.readUInt32LE(e - 20) === 0x07064b50) {
    // Zip64: the real numbers are in its own record
    const z = Number(buf.readBigUInt64LE(e - 12));
    if (!inZip(buf, z, 56)) throw damagedZip('its record of large sizes is past its end');
    count = Number(buf.readBigUInt64LE(z + 32));
    p = Number(buf.readBigUInt64LE(z + 48));
  }
  if (count && !inZip(buf, p, 46)) throw damagedZip('its list of files starts past its end');
  return [count, p];
}

// Entry i of a zip's list of files, at p: { name, entry (as a message names it), method (0 stored, 8 deflated), data
// (its bytes as packed), next (where the list's next entry is) }, each place and size checked before it is read
function zipEntry(buf, p, i) {
  if (!inZip(buf, p, 46)) throw damagedZip(`its list of files runs past its end at entry ${i + 1}`);
  if (buf.readUInt32LE(p) !== 0x02014b50) throw damagedZip(`entry ${i + 1} of its list of files is not an entry`);
  const nameLen = buf.readUInt16LE(p + 28),
    extraLen = buf.readUInt16LE(p + 30),
    noteLen = buf.readUInt16LE(p + 32);
  if (!inZip(buf, p + 46, nameLen + extraLen + noteLen))
    throw damagedZip(`its list of files runs past its end at entry ${i + 1}`);
  const name = buf.toString('utf8', p + 46, p + 46 + nameLen),
    entry = `entry ${i + 1} (${sayable(name)})`;
  let local = buf.readUInt32LE(p + 42),
    csize = buf.readUInt32LE(p + 20);
  // Zip64: sizes and offset in the extra field when the 32-bit ones are 0xffffffff
  const ext = buf.subarray(p + 46 + nameLen, p + 46 + nameLen + extraLen);
  for (let q = 0; q + 4 <= ext.length;) {
    const id = ext.readUInt16LE(q),
      len = ext.readUInt16LE(q + 2);
    if (id === 1) {
      let r = q + 4;
      const big = () => {
        if (r + 8 > Math.min(ext.length, q + 4 + len))
          throw damagedZip(`${entry} lacks the large sizes it says it has`);
        return Number(ext.readBigUInt64LE(r));
      };
      if (buf.readUInt32LE(p + 24) === 0xffffffff) r += 8; // uncompressed size
      if (buf.readUInt32LE(p + 20) === 0xffffffff) {
        csize = big();
        r += 8;
      }
      if (local === 0xffffffff) local = big();
    }
    q += 4 + len;
  }
  if (!inZip(buf, local, 30)) throw damagedZip(`${entry} starts past the end of the file`);
  if (buf.readUInt32LE(local) !== 0x04034b50) throw damagedZip(`${entry} is not where its list of files says`);
  const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
  if (!inZip(buf, start, csize)) throw damagedZip(`${entry} runs past the end of the file`);
  return {
    name,
    entry,
    method: buf.readUInt16LE(p + 10),
    data: buf.subarray(start, start + csize),
    next: p + 46 + nameLen + extraLen + noteLen,
  };
}

// A 3MF: every build item, with its transform, and the components it is made of (in this model file or another).
// limits: { triangles, places, depth, max } (MESH_LIMITS): what it places is counted first, and a file past a limit is
// refused before anything is placed, as is a corner that is not three numbers, a triangle naming a corner its object
// hasn't, an object more than `depth` (16) levels deep inside others, and an object that holds itself.
export function read3mf(buf, limits = {}) {
  const {
    triangles: most = MESH_LIMITS.triangles,
    places: follows = MESH_LIMITS.places,
    depth: deepest = MESH_LIMITS.depth,
    text: longest = MESH_LIMITS.text,
  } = limits;
  const files = unzip(buf, limits);
  const models = Object.fromEntries(
    Object.entries(files)
      .filter(([n, d]) => d && /\.model$/i.test(n))
      .map(([n, d]) => ['/' + n.replace(/^\//, ''), asText(d, `the 3MF's model file ${sayable(n)}`, longest)]),
  );
  const root = Object.keys(models).find((n) => /^\/3D\/3dmodel\.model$/i.test(n)) || Object.keys(models)[0];
  if (!root) throw new Error('no 3D model in the 3MF');
  const objects = readObjects3mf(models, most, follows);
  const items = [];
  for (const it of models[root].matchAll(/<item\b([^>]*)\/>/g)) {
    // (counted as they are read: a small file can name millions of build items, each one more placing)
    if (items.length >= follows) throw tooManyPlaces(follows);
    items.push({
      ref: `${attr3mf(it[1], 'p:path') || root}#${attr3mf(it[1], 'objectid')}`,
      transform: attr3mf(it[1], 'transform'),
    });
  }
  const tops = items.length
    ? items
    : Object.keys(objects)
        .filter((k) => k.startsWith(root))
        .map((ref) => ({ ref }));
  // How many triangles and placings each object brings, with all it holds (by depth). An object deeper than cad follows
  // is refused, not left out: the model would look whole and not be; so is one that holds itself.
  const memo = new Map(),
    holding = new Set(),
    named = (key) => `object ${sayable(key.split('#')[1])} (${sayable(key.split('#')[0].replace(/^\//, ''))})`;
  const tally = (key, depth) => {
    const o = objects[key];
    if (!o) return [0, 0];
    if (holding.has(key)) throw new Error(`the 3MF's ${named(key)} holds itself, so it has no end`);
    if (depth > deepest)
      throw new Error(
        `the 3MF holds ${named(key)} more than ${deepest} levels deep inside others, the most cad follows`,
      );
    const k = `${key}@${depth}`;
    if (!memo.has(k)) {
      const sum = [o.tris.length, 1];
      holding.add(key);
      for (const c of o.components) {
        const [t, n] = tally(c.ref, depth + 1);
        sum[0] += t;
        sum[1] += n;
      }
      holding.delete(key);
      memo.set(k, sum);
    }
    return memo.get(k);
  };
  const total = [0, 0];
  for (const it of tops) {
    const [t, n] = tally(it.ref, 0);
    total[0] += t;
    total[1] += n;
  }
  if (total[0] > most)
    throw new Error(`the 3MF places ${grouped(total[0])} triangles, more than the ${grouped(most)} cad reads`);
  if (total[1] > follows) throw tooManyPlaces(follows, total[1]);
  const out = [];
  const place = (key, M, depth = 0) => {
    const o = objects[key];
    if (!o || depth > deepest) return; // (refused above)
    for (const t of o.tris) {
      const placed = t.map((v) => apply3mf(M, v));
      // (finite corners and finite transforms can still multiply past what a number holds: 1e200 placed at 1e200)
      if (!placed.every(finite))
        throw new Error(`the 3MF places object ${key.split('#')[1]} so far out that its corners are not numbers`);
      out.push(placed);
    }
    for (const c of o.components) place(c.ref, mul3mf(parse3mf(c.transform), M), depth + 1);
  };
  for (const it of tops) place(it.ref, parse3mf(it.transform));
  if (!out.length) throw new Error('the 3MF has no triangles');
  return out;
}
const attr3mf = (s, k) => {
  const m = s.match(new RegExp(`(?:^|\\s)${k}="([^"]*)"`));
  return m ? m[1] : undefined;
};
// Every object in a 3MF's model files: "<file>#<id>" -> { tris, components }, its corners checked as it is read
// (Everything is counted as it is read, not after: a file that unpacks to 512 MB of corners, triangles or components
// would otherwise hold gigabytes before a limit was looked at. A part holds at most three corners for each triangle.)
function readObjects3mf(models, most, follows) {
  const objects = {};
  let held = 0,
    corners = 0,
    named = 0;
  for (const [file, xml] of Object.entries(models)) {
    for (const [attrs, body] of objects3mf(xml)) {
      const id = attr3mf(attrs, 'id'),
        where = `object ${id} (${file.slice(1)})`;
      const verts = [];
      for (const v of body.matchAll(/<vertex\b([^>]*)\/>/g)) {
        if (++corners > most * 3) throw new Error(`the 3MF holds more than the ${grouped(most * 3)} corners cad reads`);
        const p = ['x', 'y', 'z'].map((k) => Number(attr3mf(v[1], k) ?? NaN));
        if (!finite(p)) throw new Error(`the 3MF's corner ${verts.length + 1} of ${where} is not three numbers`);
        verts.push(p);
      }
      const tris = [];
      for (const t of body.matchAll(/<triangle\b([^>]*)\/>/g)) {
        if (++held > most) throw new Error(`the 3MF holds more than the ${grouped(most)} triangles cad reads`);
        const ids = ['v1', 'v2', 'v3'].map((k) => Number(attr3mf(t[1], k)));
        const bad = ids.find((i) => !(Number.isInteger(i) && i >= 0 && i < verts.length));
        if (bad !== undefined)
          throw new Error(
            `the 3MF's triangle ${tris.length + 1} of ${where} names corner ${Number.isFinite(bad) ? bad + 1 : 'none'}, and the object has ${verts.length}`,
          );
        tris.push(ids.map((i) => verts[i]));
      }
      const components = [];
      for (const c of body.matchAll(/<component\b([^>]*)\/>/g)) {
        // (each component named is a placing, or names nothing: either way more than cad follows is refused)
        if (++named > follows) throw tooManyPlaces(follows);
        components.push({
          ref: `${attr3mf(c[1], 'p:path') || file}#${attr3mf(c[1], 'objectid')}`,
          transform: attr3mf(c[1], 'transform'),
        });
      }
      objects[`${file}#${id}`] = { tris, components };
    }
  }
  return objects;
}
const tooManyPlaces = (follows, n) =>
  new Error(
    n
      ? `the 3MF places its objects ${grouped(n)} times, more than the ${grouped(follows)} cad follows`
      : `the 3MF places its objects more than the ${grouped(follows)} times cad follows`,
  );
// Each <object …>…</object> in a model file, as [its attributes, what it holds], read in one pass. (A pattern that
// looks for the closing tag from every opening one takes time by the square of the file: a few kilobytes of <object>
// with no </object> would hold cad for minutes.) An object never closed ends the reading, as nothing after it can be.
function* objects3mf(xml) {
  for (let at = 0; ;) {
    const s = xml.indexOf('<object', at);
    if (s < 0) return;
    if (/\w/.test(xml[s + 7] ?? '')) {
      at = s + 7; // <objects…>, another tag
      continue;
    }
    const open = xml.indexOf('>', s);
    if (open < 0) return;
    const close = xml.indexOf('</object>', open);
    if (close < 0) return;
    yield [xml.slice(s + 7, open), xml.slice(open + 1, close)];
    at = close + 9;
  }
}
// 3MF transforms are 3 × 4, row vectors: p' = p · M (m00 m01 m02 m10 m11 m12 m20 m21 m22 m30 m31 m32)
const parse3mf = (s) => {
  if (!s) return [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const m = s.trim().split(/\s+/).map(Number);
  if (m.length !== 12 || !m.every(Number.isFinite)) throw new Error(`the 3MF's transform "${s}" is not twelve numbers`);
  return m;
};
const apply3mf = (m, [x, y, z]) => [
  x * m[0] + y * m[3] + z * m[6] + m[9],
  x * m[1] + y * m[4] + z * m[7] + m[10],
  x * m[2] + y * m[5] + z * m[8] + m[11],
];
const mul3mf = (a, b) => {
  // a then b
  const r = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++)
      r.push((i < 3 ? 0 : b[9 + j]) + a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]);
  return r;
};

// ---- measuring ----

// An empty mesh has no size and no volume: both refuse it, rather than give Infinity and NaN to the sums after them
const someTriangles = (tris) => {
  if (!tris?.length) throw new Error('no triangles: an empty mesh has no size or volume');
};
export function bounds(tris) {
  someTriangles(tris);
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const t of tris)
    for (const v of t)
      for (let a = 0; a < 3; a++) {
        if (v[a] < min[a]) min[a] = v[a];
        if (v[a] > max[a]) max[a] = v[a];
      }
  return { min, max, size: max.map((m, a) => m - min[a]) };
}
export function volume(tris) {
  someTriangles(tris);
  return Math.abs(
    tris.reduce(
      (s, [a, b, c]) =>
        s +
        (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) /
          6,
      0,
    ),
  );
}

// The cross-section at axis = v: segments in the plane's (across, up) coordinates
export function section(tris, axis, v) {
  const [u, w] = planeAxes(axis),
    segs = [];
  for (const t of tris) {
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i],
        b = t[(i + 1) % 3],
        da = a[axis] - v,
        db = b[axis] - v;
      if ((da < 0 && db >= 0) || (da >= 0 && db < 0)) {
        const f = da / (da - db);
        pts.push([a[u] + f * (b[u] - a[u]), a[w] + f * (b[w] - a[w])]);
      }
    }
    if (pts.length === 2) segs.push(pts);
  }
  return segs;
}

// Where to take sections along z so that, together, they hold all of a solid that lies within the slab from lo to hi
// (open: a part only touching a face of it is outside) to half of `step`, the grid's cell. They are no more than half a
// step apart up the slab, the first and last just inside its faces, so a feature as thick as half a cell is caught as
// a cell of the grid catches it. Where a face leans, the outline it makes moves across as the section rises, by its
// lean (its normal's z over its normal across) for each mm up, so a stretch is cut finer until no face's outline moves
// more than half a step from one section to the next. A face lying flat moves no outline: the sections either side of
// it hold what it covers.
export function slabLevels(tris, lo, hi, step) {
  const eps = 1e-5,
    a = lo + eps,
    b = hi - eps,
    n0 = Math.max(1, Math.ceil((b - a) / (step / 2))),
    gap = (b - a) / n0,
    need = new Float64Array(n0);
  for (const [p, q, r] of tris) {
    const z0 = Math.max(a, Math.min(p[2], q[2], r[2])),
      z1 = Math.min(b, Math.max(p[2], q[2], r[2]));
    if (!(z1 > z0)) continue;
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
      v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const nx = u[1] * v[2] - u[2] * v[1],
      ny = u[2] * v[0] - u[0] * v[2],
      nz = u[0] * v[1] - u[1] * v[0],
      across = Math.hypot(nx, ny);
    if (!(across > 1e-12)) continue;
    const lean = Math.abs(nz) / across;
    for (let i = Math.max(0, Math.floor((z0 - a) / gap)); i < n0 && a + i * gap < z1; i++)
      need[i] = Math.max(need[i], lean * (Math.min(z1, a + (i + 1) * gap) - Math.max(z0, a + i * gap)));
  }
  const out = [a];
  for (let i = 0; i < n0; i++) {
    const m = Math.max(1, Math.ceil((2 * need[i]) / step));
    for (let k = 1; k <= m; k++) out.push(a + gap * (i + k / m));
  }
  return out;
}

// Where a line through a section, at height h, is inside: [[from, to], …] across
export function crossings(segs, h) {
  const xs = [];
  for (const [a, b] of segs)
    if ((a[1] < h && b[1] >= h) || (a[1] >= h && b[1] < h))
      xs.push(a[0] + ((h - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
  xs.sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
  return out;
}

// Where a line along an axis, through the point `at` (the other two coordinates), is inside the solid
export function spans(tris, axis, at) {
  const [u, w] = planeAxes(axis),
    pu = at[0] + 1e-5,
    pw = at[1] + 1.3e-5; // off any edge
  const hits = [];
  for (const t of tris) {
    const [a, b, c] = t;
    const d = (b[u] - a[u]) * (c[w] - a[w]) - (c[u] - a[u]) * (b[w] - a[w]);
    if (!d) continue;
    const l1 = ((b[u] - pu) * (c[w] - pw) - (c[u] - pu) * (b[w] - pw)) / d,
      l2 = ((c[u] - pu) * (a[w] - pw) - (a[u] - pu) * (c[w] - pw)) / d,
      l3 = 1 - l1 - l2;
    if (l1 >= 0 && l2 >= 0 && l3 >= 0) hits.push(l1 * a[axis] + l2 * b[axis] + l3 * c[axis]);
  }
  hits.sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i + 1 < hits.length; i += 2) out.push([hits[i], hits[i + 1]]);
  return out;
}

// Join a section's segments into outlines (closed where they meet up)
export function loops(segs, eps = 1e-4) {
  const key = (p) => `${Math.round(p[0] / eps)},${Math.round(p[1] / eps)}`;
  const from = new Map();
  segs.forEach((s, i) => {
    for (const p of s) {
      const k = key(p);
      if (!from.has(k)) from.set(k, []);
      from.get(k).push(i);
    }
  });
  const used = new Set(),
    out = [];
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const line = [segs[i][0], segs[i][1]];
    for (;;) {
      const end = line[line.length - 1],
        next = (from.get(key(end)) || []).find((j) => !used.has(j));
      if (next === undefined) break;
      used.add(next);
      const [p, q] = segs[next];
      line.push(key(p) === key(end) ? q : p);
    }
    out.push(line);
  }
  return out;
}

// The stretches along an axis where the cross-section stays the same. The section can only change at a vertex, so it
// is taken once between each pair of neighbouring vertex positions, and equal neighbours are merged. Stretches that
// change all along (a taper, a curve) come out as one stretch marked `varies`. Sections are compared by shape (where a
// grid of lines through them is inside, within tol), so a curve triangulated differently along its length still counts
// as the same. A mesh with more distinct positions than `max` is sampled evenly instead.
export function profiles(tris, axis, { max = 4000, tol = 0.05 } = {}) {
  const { min, max: hi } = bounds(tris);
  let cuts = [...new Set(tris.flatMap((t) => t.map((v) => Math.round(v[axis] * 1000) / 1000)))].sort((a, b) => a - b);
  if (cuts.length > max)
    cuts = Array.from({ length: max + 1 }, (_, i) => min[axis] + ((hi[axis] - min[axis]) * i) / max);
  // A section's signature is its shape, not its triangulation: where lines across it, and up it, are inside
  const [u, w] = planeAxes(axis),
    grid = 48;
  const lines = (a) => Array.from({ length: grid }, (_, i) => min[a] + ((hi[a] - min[a]) * (i + 0.5)) / grid);
  const swap = (segs) => segs.map((sg) => sg.map(([x, y]) => [y, x]));
  const sig = (segs) => [
    ...lines(w).map((h) => crossings(segs, h).flat()),
    ...lines(u).map((h) => crossings(swap(segs), h).flat()),
  ];
  // The same shape: every line crosses it as often, at places within tol (a curve's facets move a crossing a little)
  const same = (a, b) => a.every((l, i) => l.length === b[i].length && l.every((x, j) => Math.abs(x - b[i][j]) <= tol));
  const runs = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const at = (cuts[i] + cuts[i + 1]) / 2,
      segs = section(tris, axis, at),
      s = sig(segs);
    const last = runs[runs.length - 1];
    if (last && same(last.sig, s)) last.to = cuts[i + 1];
    else runs.push({ from: cuts[i], to: cuts[i + 1], sig: s, at, segs });
  }
  // Short runs that differ from each neighbour are a changing stretch (a taper or curve): merge them
  const out = [];
  for (const r of runs) {
    const last = out[out.length - 1],
      short = (x) => x.to - x.from < (hi[axis] - min[axis]) / 200;
    if (last && short(r) && (last.varies || short(last))) {
      last.to = r.to;
      last.varies = true;
    } else out.push({ ...r, varies: false });
  }
  // Number the distinct shapes: a stretch with the same section as an earlier one gets its number
  const distinct = [];
  for (const r of out) {
    if (!r.varies) {
      r.at = (r.from + r.to) / 2;
      r.segs = section(tris, axis, r.at);
    } // the middle: clear of any lead-in at its ends
    Object.assign(r, profileOf(r.segs));
    if (r.varies || r.empty) continue;
    r.shape = distinct.findIndex((x) => same(x, r.sig));
    if (r.shape < 0) {
      distinct.push(r.sig);
      r.shape = distinct.length - 1;
    }
  }
  for (const r of out) delete r.sig;
  return out;
}

// A cross-section described: its extent, and its height bands: the heights over which it has the same number of separate
// pieces across (one for a plate; three where a key stands up between two lips), split again at steps in the outline. Each band gives the pieces at its
// bottom and top and at their widest; `straight` when the sides don't move within the band (no slope or curve).
export function profileOf(segs) {
  if (!segs.length) return { empty: true, bands: [] };
  const pts = segs.flat(),
    us = pts.map((p) => p[0]),
    ws = pts.map((p) => p[1]);
  const extent = { across: [Math.min(...us), Math.max(...us)], up: [Math.min(...ws), Math.max(...ws)] };
  const levels = [...new Set(ws.map((w) => Math.round(w * 1000) / 1000))].sort((a, b) => a - b);
  const raw = [];
  for (let i = 0; i + 1 < levels.length; i++) {
    const r = { from: levels[i], to: levels[i + 1], inside: crossings(segs, (levels[i] + levels[i + 1]) / 2) };
    if (r.to - r.from < 0.02 && raw.length) raw[raw.length - 1].to = r.to;
    else raw.push(r); // slivers between facets
  }
  // Steps: flat stretches of outline (a ledge, a shoulder) start a new band even when the piece count doesn't change
  const steps = new Set(
    segs
      .filter(([a, b]) => Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(a[0] - b[0]) > 0.05)
      .map(([a]) => Math.round(a[1] * 1000) / 1000),
  );
  const bands = [];
  for (const r of raw) {
    const last = bands[bands.length - 1];
    if (last && last.pieces === r.inside.length && ![...steps].some((h) => Math.abs(h - r.from) < 0.02)) {
      last.to = r.to;
      last.top = r.inside;
      last.n++;
      last.widest = last.widest.map(([a, b], j) => [Math.min(a, r.inside[j][0]), Math.max(b, r.inside[j][1])]);
    } else
      bands.push({
        from: r.from,
        to: r.to,
        pieces: r.inside.length,
        bottom: r.inside,
        top: r.inside,
        widest: r.inside,
        n: 1,
      });
  }
  const near = (x, y) => x.every(([a, b], j) => Math.abs(a - y[j][0]) < 0.01 && Math.abs(b - y[j][1]) < 0.01);
  for (const g of bands) {
    g.straight = near(g.bottom, g.top) && near(g.bottom, g.widest);
    g.inside = g.widest;
    delete g.n;
  }
  return { extent, bands, curved: bands.some((g) => !g.straight), loops: loops(segs) };
}

// ---- comparing ----

// The 24 ways to turn a part a quarter turn at a time, as 3 × 3 matrices (rows), with names like "rx90 rz180"
export const turns = (() => {
  const rot = (a, q) => {
    const c = [1, 0, -1, 0][q],
      s = [0, 1, 0, -1][q],
      m = {
        0: [
          [1, 0, 0],
          [0, c, -s],
          [0, s, c],
        ],
        1: [
          [c, 0, s],
          [0, 1, 0],
          [-s, 0, c],
        ],
        2: [
          [c, -s, 0],
          [s, c, 0],
          [0, 0, 1],
        ],
      };
    return m[a];
  };
  const mul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, x, k) => s + x * B[k][j], 0)));
  const seen = new Map();
  for (const [a0, q0] of [
    [0, 0],
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 1],
    [1, 3],
  ])
    for (let q1 = 0; q1 < 4; q1++) {
      const M = mul(rot(2, q1), rot(a0, q0)),
        k = JSON.stringify(M);
      const name = [q0 ? `r${AXES[a0]}${q0 * 90}` : '', q1 ? `rz${q1 * 90}` : ''].filter(Boolean).join(' ') || 'none';
      if (!seen.has(k)) seen.set(k, { name, M });
    }
  return [...seen.values()];
})();
export const turn = (tris, M, shift = [0, 0, 0]) =>
  tris.map((t) => t.map((v) => M.map((r, i) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2] + shift[i])));

// "rz90 rx180 t1,2,3" -> { M, shift }: turns applied in order, then the shift
export function parsePlacement(s) {
  let M = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    shift = [0, 0, 0];
  for (const w of String(s).trim().split(/\s+/).filter(Boolean)) {
    const r = w.match(/^r([xyz])(-?\d+)$/),
      t = w.match(/^t(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)$/);
    if (r) {
      const q = (((+r[2] / 90) % 4) + 4) % 4;
      if (!Number.isInteger(q)) throw new Error(`${w}: quarter turns only (90, 180, 270)`);
      const one = turns.find((x) => x.name === (q ? `r${r[1]}${q * 90}` : 'none'))?.M || rotOne(axisOf(r[1]), q);
      M = one.map((row) => M[0].map((_, j) => row.reduce((s2, x, k) => s2 + x * M[k][j], 0)));
    } else if (t) shift = shift.map((v, i) => v + +t[i + 1]);
    else throw new Error(`placement "${w}": use rx90, ry180, rz270 and t<x>,<y>,<z>`);
  }
  return { M, shift };
}
const rotOne = (a, q) => {
  const c = [1, 0, -1, 0][q],
    s = [0, 1, 0, -1][q];
  return {
    0: [
      [1, 0, 0],
      [0, c, -s],
      [0, s, c],
    ],
    1: [
      [c, 0, s],
      [0, 1, 0],
      [-s, 0, c],
    ],
    2: [
      [c, -s, 0],
      [s, c, 0],
      [0, 0, 1],
    ],
  }[a];
};

// Nearest-point queries on a mesh, through a grid of its triangles
export function surface(tris) {
  const { min, size } = bounds(tris);
  const h = Math.max(Math.cbrt(((size[0] + 1) * (size[1] + 1) * (size[2] + 1)) / Math.max(tris.length, 1)) * 1.5, 0.2);
  const dims = size.map((s) => Math.max(1, Math.ceil((s + 1e-9) / h)));
  const cell = (v, a) => Math.min(dims[a] - 1, Math.max(0, Math.floor((v - min[a]) / h)));
  const grid = new Map(),
    id = (i, j, k) => (i * dims[1] + j) * dims[2] + k;
  const normals = tris.map(([a, b, c]) => {
    const u = sub(b, a),
      v = sub(c, a),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = Math.hypot(...n) || 1;
    return n.map((x) => x / l);
  });
  tris.forEach((t, n) => {
    const lo = [0, 1, 2].map((a) => cell(Math.min(t[0][a], t[1][a], t[2][a]), a)),
      hi = [0, 1, 2].map((a) => cell(Math.max(t[0][a], t[1][a], t[2][a]), a));
    for (let i = lo[0]; i <= hi[0]; i++)
      for (let j = lo[1]; j <= hi[1]; j++)
        for (let k = lo[2]; k <= hi[2]; k++) {
          const c = id(i, j, k);
          if (!grid.has(c)) grid.set(c, []);
          grid.get(c).push(n);
        }
  });
  const far = Math.max(...dims);
  // nearest(p) -> { d (signed: + outside, - inside), q (the nearest point), n (its triangle) }
  const nearest = (p) => {
    const c = [0, 1, 2].map((a) => Math.floor((p[a] - min[a]) / h));
    let best = null;
    for (
      let r = 0;
      r <= far + Math.ceil(Math.max(...[0, 1, 2].map((a) => Math.max(-c[a], c[a] - dims[a] + 1, 0))));
      r++
    ) {
      for (let i = c[0] - r; i <= c[0] + r; i++)
        for (let j = c[1] - r; j <= c[1] + r; j++)
          for (let k = c[2] - r; k <= c[2] + r; k++) {
            if (Math.max(Math.abs(i - c[0]), Math.abs(j - c[1]), Math.abs(k - c[2])) !== r) continue; // this ring only
            if (i < 0 || j < 0 || k < 0 || i >= dims[0] || j >= dims[1] || k >= dims[2]) continue;
            for (const n of grid.get(id(i, j, k)) || []) {
              const q = closest(p, tris[n]),
                d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
              if (!best || d < best.dist - 1e-12) best = { dist: d, q, n };
            }
          }
      // Anything in a farther ring is at least r × h away (less the distance from p to its cell's edge)
      if (best && best.dist <= r * h) break;
    }
    if (!best) return null;
    const v = sub(p, best.q),
      nn = normals[best.n];
    let sign = Math.sign(v[0] * nn[0] + v[1] * nn[1] + v[2] * nn[2]);
    if (best.dist > 1e-9 && Math.abs(v[0] * nn[0] + v[1] * nn[1] + v[2] * nn[2]) < best.dist * 0.5)
      sign = pseudoSign(
        p,
        best,
        (grid.get(id(...[0, 1, 2].map((a) => cell(best.q[a], a)))) || []).map((n) => tris[n]),
        (grid.get(id(...[0, 1, 2].map((a) => cell(best.q[a], a)))) || []).map((n) => normals[n]),
      ); // near an edge: ask the neighbours
    return { d: (sign || 1) * best.dist, q: best.q, n: best.n };
  };
  return { nearest, normals };
}
// At an edge or corner the nearest face's normal can point either way: average the normals of the faces that share the
// nearest point
function pseudoSign(p, best, tris, normals) {
  // tris and normals: the faces near the nearest point
  const q = best.q,
    v = sub(p, q),
    acc = [0, 0, 0];
  tris.forEach((t, n) => {
    if (Math.hypot(...sub(closest(q, t), q)) < 1e-6) for (let a = 0; a < 3; a++) acc[a] += normals[n][a];
  });
  return Math.sign(v[0] * acc[0] + v[1] * acc[1] + v[2] * acc[2]);
}

// The point of triangle t nearest p (Ericson, Real-Time Collision Detection, 5.1.5)
export function closest(p, [a, b, c]) {
  const ab = sub(b, a),
    ac = sub(c, a),
    ap = sub(p, a);
  const at = (s, t) => [a[0] + ab[0] * s + ac[0] * t, a[1] + ab[1] * s + ac[1] * t, a[2] + ab[2] * s + ac[2] * t];
  const d1 = dot(ab, ap),
    d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b),
    d3 = dot(ab, bp),
    d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
  const cp = sub(p, c),
    d5 = dot(ab, cp),
    d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w];
  }
  const den = 1 / (va + vb + vc);
  return at(vb * den, vc * den);
}

// Points spread evenly over a surface, by area; the same points every run (a fixed seed)
export function sample(tris, n) {
  const areas = tris.map(([a, b, c]) => {
    const u = sub(b, a),
      v = sub(c, a);
    return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  });
  const total = areas.reduce((s, x) => s + x, 0),
    cum = [];
  areas.reduce((s, x, i) => (cum[i] = s + x), 0);
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = rnd() * total;
    let lo = 0,
      hi = cum.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (cum[m] < r) lo = m + 1;
      else hi = m;
    }
    const [a, b, c] = tris[lo];
    let s = rnd(),
      t = rnd();
    if (s + t > 1) {
      s = 1 - s;
      t = 1 - t;
    }
    out.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * s + (c[k] - a[k]) * t));
  }
  return out;
}

// Lay `moving` over `fixed`: try the quarter turns whose bounding box matches best, centre them, then shift by the mean
// offset to the nearest points a few times. Returns { name, M, shift, score (mean distance) }.
export function align(moving, fixed, { samples = 1500 } = {}) {
  const F = bounds(fixed),
    S = surface(fixed),
    centre = (b) => b.min.map((m, a) => (m + b.max[a]) / 2);
  const tried = turns.map((t) => {
    const b = bounds(turn(moving, t.M));
    return { ...t, b, fit: b.size.reduce((s, x, a) => s + Math.abs(x - F.size[a]), 0) };
  });
  const bestFit = Math.min(...tried.map((t) => t.fit));
  const results = [];
  for (const t of tried.filter((x) => x.fit <= bestFit + 0.5)) {
    let shift = sub(centre(F), centre(t.b));
    const pts = sample(turn(moving, t.M), samples);
    let score = Infinity;
    for (let it = 0; it < 10; it++) {
      const off = [0, 0, 0];
      let sum = 0;
      for (const p of pts) {
        const q = [p[0] + shift[0], p[1] + shift[1], p[2] + shift[2]],
          n = S.nearest(q);
        sum += Math.abs(n.d);
        for (let a = 0; a < 3; a++) off[a] += n.q[a] - q[a];
      }
      score = sum / pts.length;
      const step = off.map((x) => x / pts.length);
      shift = shift.map((x, a) => x + step[a]);
      if (Math.hypot(...step) < 1e-4) break;
    }
    results.push({ name: t.name, M: t.M, shift, score });
  }
  return results.sort((a, b) => a.score - b.score)[0];
}

// How far each sampled point of `from` is from the surface of `to`, signed (+: outside `to`, -: inside it)
export function deviation(from, to, { samples = 20000 } = {}) {
  const S = surface(to);
  return sample(from, samples).map((p) => ({ p, d: S.nearest(p).d }));
}

// The worst places: the largest deviations, at least `apart` mm from each other
export function worst(points, { count = 5, apart = 3 } = {}) {
  const out = [];
  for (const x of [...points].sort((a, b) => Math.abs(b.d) - Math.abs(a.d))) {
    if (out.length >= count) break;
    if (out.every((o) => Math.hypot(...sub(o.p, x.p)) >= apart)) out.push(x);
  }
  return out;
}

export function stats(points) {
  const a = points.map((x) => Math.abs(x.d)).sort((p, q) => p - q),
    n = a.length;
  const pct = (f) => a[Math.min(n - 1, Math.floor(f * n))];
  return {
    max: a[n - 1],
    mean: a.reduce((s, x) => s + x, 0) / n,
    p95: pct(0.95),
    signed: points.reduce((s, x) => s + x.d, 0) / n,
  };
}

// Licences that limit what can be made from a model (non-commercial, no derivatives, share-alike)
export const limitingLicence = (s) =>
  /\b(NC|ND|SA)\b|non-?commercial|no-?deriv|share-?alike|share alike/i.test(String(s || ''));
