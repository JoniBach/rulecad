// cad clone: a published circuit board (a KiCad .kicad_pcb, a file or a GitHub link) into a rule set, so designs can
// redraw it by rules. The rule set keeps the circuit (parts, pads, nets, planes, outline) with where it came from and
// its licence, and a few numbers designs start from (size, thickness, copper layers), each traced to the source.
// Nothing from the file is ever run: it is read as data.
import fs from 'node:fs';
import path from 'node:path';
const nodePath = path;
import { wsRoot, refusePrinterAsSetName } from './workspace.mjs';
import { checkDesign, writeDesign } from './own-files.mjs';
import { pcbEngine } from './design.mjs';
import { MESH_LIMITS } from './mesh.mjs';
import { plainFileName } from './names.mjs';

const today = () => new Date().toISOString().slice(0, 10);
// Licences that ask boards made from the source to stay under them (or forbid that use): said when cloning
export const reciprocal = (s) =>
  /CERN-OHL-S|CERN Open Hardware Licence Version 2 - Strongly|GPL|share-?alike|\bSA\b/i.test(String(s || ''));
export const limiting = (s) => /\b(NC|ND)\b|non-?commercial|no-?deriv/i.test(String(s || ''));

// A GitHub file link (github.com/<owner>/<repo>/blob/<ref>/<path>) -> { owner, repo, ref, file }, else null
export function githubFile(link) {
  const m = String(link).match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(?:blob|raw)\/([^/]+)\/(.+\.kicad_pcb)$/);
  return m ? { owner: m[1], repo: m[2], ref: m[3], file: decodeURIComponent(m[4]) } : null;
}

async function getJSON(url) {
  const r = await fetch(url, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'rulecad' } });
  if (!r.ok) throw new Error(`GitHub said ${r.status} for ${url}`);
  return r.json();
}

// What cad clone downloads or reads from a board's folder is at most MESH_LIMITS.download (64 MB) a file: a bigger one,
// from a repository nobody here checked, is refused with the limit named rather than read into memory whole. (said: a
// refusal that is told as it is, not passed over for another way to the same model.)
const said = (message) => Object.assign(new Error(message), { said: true });
const tooLarge = (what, max) => said(`${what} is more than the ${max / (1024 * 1024)} MB cad clone reads`);
const notFile = (what) =>
  said(`${what} is not a file (it is a folder, a device or a pipe), so cad clone doesn't read it`);

/**
 * A downloaded file's text, stopped at max bytes: refused at once if the server says it is bigger, else as soon as more
 * than max has come.
 * @param {Response} r the server's answer @param {string} what the file, for the message
 * @param {number} [max] bytes (MESH_LIMITS.download) @returns {Promise<string>}
 */
export async function textOf(r, what, max = MESH_LIMITS.download) {
  if (Number(r.headers?.get('content-length')) > max) {
    await r.body?.cancel().catch(() => {});
    throw tooLarge(what, max);
  }
  if (!r.body) return '';
  const chunks = [];
  let n = 0;
  // (leaving the loop by throwing cancels the download)
  for await (const c of r.body) {
    if ((n += c.length) > max) throw tooLarge(what, max);
    chunks.push(c);
  }
  // (read as the server's answer's own text() reads it: a byte order mark at the start is not part of the text)
  return new TextDecoder().decode(Buffer.concat(chunks));
}

// A file of this computer's, read the same way: refused by its size before it is read, and counted as it is read.
// Only a plain file is read: a link to a device says it has no size and never ends (so it was read until the memory
// was full), and a pipe nobody writes to held cad clone for ever (so the file is opened without waiting for one).
async function readCapped(file, what, max = MESH_LIMITS.download) {
  const fh = await fs.promises.open(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0)).catch((e) => {
    // (where a folder can't be opened at all)
    throw e.code === 'EISDIR' ? notFile(what) : e;
  });
  try {
    const is = await fh.stat();
    if (!is.isFile()) throw notFile(what);
    if (is.size > max) throw tooLarge(what, max);
    const chunks = [];
    for (let n = 0; ;) {
      const { bytesRead, buffer } = await fh.read(Buffer.allocUnsafe(1024 * 1024), 0, 1024 * 1024, null);
      if (!bytesRead) break;
      // (a file that grew since its size was asked)
      if ((n += bytesRead) > max) throw tooLarge(what, max);
      chunks.push(buffer.subarray(0, bytesRead));
    }
    return Buffer.concat(chunks).toString('utf8');
  } finally {
    await fh.close();
  }
}

// The board's text and what to record about it: from a GitHub link, pinned to the commit the link names (a branch is
// looked up), with the repository's licence; from a file, what --source and --licence say
async function fetchBoard(ref, o) {
  const gh = githubFile(ref);
  if (!gh) {
    if (!fs.existsSync(ref))
      throw new Error(
        `no file ${ref}: give a .kicad_pcb file, or a GitHub link to one (https://github.com/<owner>/<repo>/blob/<branch>/<path>.kicad_pcb)`,
      );
    return {
      text: await readCapped(ref, `the board ${path.basename(ref)}`),
      source: o.source || path.basename(ref),
      licence: o.licence || null,
      dir: path.dirname(path.resolve(ref)),
    };
  }
  const base = `https://api.github.com/repos/${gh.owner}/${gh.repo}`;
  const commit = (await getJSON(`${base}/commits/${encodeURIComponent(gh.ref)}`)).sha;
  const raw = await fetch(
    `https://raw.githubusercontent.com/${gh.owner}/${gh.repo}/${commit}/${gh.file.split('/').map(encodeURIComponent).join('/')}`,
  );
  if (!raw.ok) throw new Error(`couldn't download ${gh.file} at ${commit.slice(0, 7)} (${raw.status})`);
  let licence = o.licence || null;
  if (!licence) {
    const l = await getJSON(`${base}/license?ref=${commit}`).catch(() => null);
    const first = l?.content
      ? Buffer.from(l.content, 'base64')
          .toString('utf8')
          .split('\n')
          .map((s) => s.trim())
          .find(Boolean)
      : null;
    licence = l?.license?.spdx_id && l.license.spdx_id !== 'NOASSERTION' ? l.license.spdx_id : first;
  }
  return {
    text: await textOf(raw, `the board ${gh.file}`),
    source: `https://github.com/${gh.owner}/${gh.repo}/blob/${commit}/${gh.file}`,
    licence,
    commit,
    github: { ...gh, commit },
  };
}

// ---- the parts' 3D models ----
// KiCad's own library, by the version its path variable names (6 and later name it; older boards say KISYS3DMOD)
const KICAD = { 6: '6.0.11', 7: '7.0.11', 8: '8.0.8' };
const KICAD_LICENCE = "CC-BY-SA-4.0 with the KiCad libraries exception (designs using the models aren't bound by it)";
const fetchText = async (url, what) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  return textOf(r, what);
};
// A model as notes name it: one of the board's own by its path in the board's folder (a board read from a file) or in
// its repository (a board from GitHub), any other (one of KiCad's library, a path cad clone can't follow) as the board
// gives it. Never by its last part alone: two refused files of one name then read the same. The name is the board's
// text, so a character in it that would ring, move the cursor or hide what is written (a control character, a line or
// direction mark) is shown as its code, "\u{1b}": a board's model path could wipe its own note off the screen, and
// two names that differ only in such a character read the same. (A "\u{" written out in a name has its backslash
// shown as a code too, so no two names are shown alike.)
const shown = (name) =>
  name
    .replace(/\\(?=u\{)/g, '\\u{5c}')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (c) => `\\u{${c.codePointAt(0).toString(16)}}`);
function modelName(model, got) {
  const own = model.match(/^\$\{KIPRJMOD\}\/(.+)$/);
  if (!own) return shown(model);
  const posix = nodePath.posix;
  return shown(got.github ? posix.normalize(posix.join(posix.dirname(got.github.file), own[1])) : own[1]);
}

// Whether file is in the folder dir, or a folder in it (by its name, and by where a link in the way leads)
function inside(dir, file) {
  const within = (d, f) => {
    const rel = nodePath.relative(d, f);
    return rel !== '' && rel !== '..' && !rel.startsWith(`..${nodePath.sep}`) && !nodePath.isAbsolute(rel);
  };
  if (!within(dir, file)) return false;
  try {
    return within(fs.realpathSync(dir), fs.realpathSync(file));
  } catch {
    return true; // (no such file yet: reading it finds nothing, and says so)
  }
}

// base + rest, refused if the address it makes leads out of base. (A web address reads "%2e%2e" and a backslash as
// ".." and "/", so a path the checks on its words pass can still climb to another repository, or out of KiCad's
// library, and be copied in under a licence that isn't its own.)
function under(base, rest, what) {
  const url = base + rest;
  if (!new URL(url).pathname.startsWith(new URL(base).pathname))
    throw new Error(`its path leaves ${what}, so cad clone doesn't follow it`);
  return url;
}

/**
 * Where a model's file comes from: { url, licence } (or { file } for a board read from a file), or null. A path that
 * leads out of the board's folder, its repository or KiCad's library is refused.
 * @param {string} path the model's path as the board gives it
 * @param {{ dir?: string, github?: { owner: string, repo: string, commit: string, file: string }, licence?: string }} got where the board came from
 * @returns {Promise<{ url?: string, file?: string, dir?: string, licence?: string | null, kicad?: boolean } | null>}
 */
export async function modelSource(path, got) {
  const kicad = path.match(/^\$\{(?:KICAD(\d+)_3DMODEL_DIR|KISYS3DMOD)\}\/(.+)$/);
  if (kicad)
    return {
      url: under(
        `https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/${KICAD[kicad[1]] ?? KICAD[6]}/`,
        kicad[2],
        "KiCad's model library",
      ),
      licence: KICAD_LICENCE,
      kicad: true,
    };
  const own = path.match(/^\$\{KIPRJMOD\}\/(.+)$/);
  if (!own) return null;
  // A board's own models are in its folder: a path that climbs out of it (../, or one from the top of the disc) is
  // refused, so a board from elsewhere can't have cad clone copy a file of this computer into the workspace. (From
  // GitHub, the path may lead anywhere in the board's repository, which is fetched from GitHub, never from this disc.)
  if (!got.github) {
    if (!got.dir) return null;
    const file = nodePath.resolve(got.dir, own[1]);
    if (!inside(got.dir, file)) throw new Error(`its path leaves the board's folder, so cad clone doesn't follow it`);
    return { file, dir: got.dir };
  }
  // In the source's repository, next to its board; a path into a submodule goes on in the submodule's repository
  const { owner, repo, commit, file } = got.github,
    parts = nodePath.posix.normalize(nodePath.posix.join(nodePath.posix.dirname(file), own[1])).split('/');
  if (parts[0] === '..' || parts[0] === '')
    throw new Error(`its path leaves the board's repository, so cad clone doesn't follow it`);
  const inRepo = under(
    `https://raw.githubusercontent.com/${owner}/${repo}/${commit}/`,
    parts.join('/'),
    "the board's repository",
  );
  const api = (o, r, x) => getJSON(`https://api.github.com/repos/${o}/${r}/${x}`);
  const top = await api(owner, repo, `contents/${encodeURIComponent(parts[0])}?ref=${commit}`).catch(() => null);
  const licenceOf = async (o, r) => (await api(o, r, 'license').catch(() => null))?.license?.spdx_id;
  if (top?.type === 'submodule') {
    const m = top.submodule_git_url.match(/github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?$/);
    if (!m) return null;
    const lic = await licenceOf(m[1], m[2]);
    return {
      url: under(
        `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${top.sha}/`,
        parts.slice(1).join('/'),
        "the board's repository",
      ),
      licence: lic && lic !== 'NOASSERTION' ? lic : null,
    };
  }
  return {
    url: inRepo,
    licence: got.licence,
  };
}

/**
 * Where a model's mesh is kept in the workspace: models/<dir>/<name>.json, named after the model's file as the board
 * gives it (and, for KiCad's library, the folder it is in there). A board can come from anyone, and on Windows a
 * backslash is a folder break as a slash is: ${KIPRJMOD}/x/y/a\..\..\..\projects\p\objects\box.wrl, which stays in
 * the board's folder, once named a design of the workspace (issue #747). So the path is split at both, and the name
 * and folder are made plain (lib/names.mjs: letters, digits, ., - and _, no leading dot, no name Windows keeps for a
 * device); a model whose file would be one already given out (in `taken`, which this adds to; on Windows and macOS
 * R.json and r.json are one file) gets -2, -3 and so on after its name.
 * @param {string} model the model's path as the board gives it @param {boolean | undefined} kicad from KiCad's library
 * @param {Set<string>} taken the files given out so far, in lower case
 * @param {(file: string) => boolean} [mayUse] whether models/<dir>/<name>.json may be written (not a file of
 * another model already in the workspace, from an earlier clone of another board: ownMesh)
 * @returns {{ dir: string, name: string }} dir is source or kicad/<folder>
 */
export function modelFile(model, kicad, taken, mayUse = () => true) {
  const parts = model.split(/[\\/]/),
    file = plainFileName(parts[parts.length - 1].replace(/\.(step|stp|wrl)$/i, ''), 'model'),
    // (the folder in KiCad's library: none, or .., is "other", never models/kicad itself)
    dir = kicad ? `kicad/${plainFileName(parts.length > 2 ? parts[parts.length - 2] : '', 'other')}` : 'source';
  let name = file;
  for (let n = 2; taken.has(`${dir}/${name}`.toLowerCase()) || !mayUse(`models/${dir}/${name}.json`); n++)
    name = `${file}-${n}`;
  taken.add(`${dir}/${name}`.toLowerCase());
  return { dir, name };
}

/**
 * Whether a model's mesh may be written at `file` (models/<dir>/<name>.json, under the workspace): nothing is there yet,
 * or the mesh there was fetched from the same `source`, by an earlier clone of this board or of one that uses the same
 * model. Another board's model of the same name, or a file of the user's own, is never written over (issue #747's attack
 * round): the model is given a name of its own. What is not a plain file (a link, a folder) is left for writeDesign to
 * refuse aloud.
 * @param {string} file @param {string} source
 * @returns {boolean}
 */
export function ownMesh(file, source) {
  const at = nodePath.join(wsRoot(), file);
  let st;
  try {
    st = fs.lstatSync(at);
  } catch {
    return true;
  }
  if (!st.isFile() || st.nlink > 1) return true;
  // (a mesh is written as {"source":..., so its start says where it came from: the whole file is not read)
  const head = Buffer.alloc(4096),
    fd = fs.openSync(at, 'r');
  let got;
  try {
    got = fs.readSync(fd, head, 0, head.length, 0);
  } finally {
    fs.closeSync(fd);
  }
  const m = head
    .subarray(0, got)
    .toString('utf8')
    .match(/^\{"source":("(?:[^"\\]|\\.)*")/);
  try {
    return !!m && JSON.parse(m[1]) === source;
  } catch {
    return false;
  }
}

// Each model the circuit's parts name, fetched once into the workspace's models/ (a mesh, where its licence lets it be
// shared and it comes as VRML) or kept as its size (a STEP file, or a shape with no licence): circuit.models[path]
async function fetchModels(circuit, got, { wrlMesh, stepBounds }, notes) {
  const out = {},
    taken = new Set(),
    paths = [...new Set(circuit.parts.filter((p) => p.model).map((p) => p.model.path))];
  for (const path of paths) {
    try {
      const src = await modelSource(path, got);
      if (!src) {
        notes.push(`no 3D model for ${shown(path)}: its path isn't one cad clone can follow`);
        continue;
      }
      const read = async (ext) => {
        if (!src.file) return fetchText(src.url.replace(/\.[^./]+$/, ext), `its ${ext} file`);
        const f = src.file.replace(/\.[^.]+$/, ext);
        // (and where a link in the board's folder leads: it must stay in the folder too)
        if (!inside(src.dir, f)) throw new Error(`its path leaves the board's folder, so cad clone doesn't follow it`);
        return readCapped(f, `its ${ext} file`);
      };
      // (a file too big to read, or one that is no file, is said, not passed over for the next way to the model)
      const unlessSaid = (e) => {
        if (e.said) throw e;
      };
      if (src.licence || src.file) {
        // VRML where there is one (KiCad's library has both): a mesh
        const wrl = /\.wrl$/i.test(path) || src.kicad ? ((await read('.wrl').catch(unlessSaid)) ?? null) : null;
        if (wrl) {
          const triangles = wrlMesh(wrl).map((t) => t.map((v) => v.map((n) => Math.round(n * 1e3) / 1e3)));
          const { dir, name } = modelFile(path, src.kicad, taken, (f) => ownMesh(f, src.url || src.file)),
            file = `models/${dir}/${name}.json`;
          writeDesign(
            nodePath.join(wsRoot(), file), // (never through a link: own-files.mjs)
            JSON.stringify({ source: src.url || src.file, licence: src.licence, triangles }),
          );
          out[path] = { mesh: file, licence: src.licence };
          continue;
        }
      }
      const step = await read(nodePath.extname(path) || '.step').catch((e) => {
        unlessSaid(e);
        return read('.step');
      });
      const box = stepBounds(step);
      if (!box) {
        notes.push(`no 3D model for ${modelName(path, got)}: its file has no points to measure`);
        continue;
      }
      out[path] = {
        box,
        ...(src.licence ? { licence: src.licence } : {}),
        size_only: src.licence
          ? 'a STEP model: drawn as the box round it'
          : 'no licence: only its size is used, drawn as a box',
      };
    } catch (e) {
      if (e.code === 'design.link') throw e; // (a link where the model goes: refused aloud, never passed over)
      notes.push(`no 3D model for ${modelName(path, got)}: ${e.message}`);
    }
  }
  return out;
}

/**
 * cad clone <board.kicad_pcb | GitHub link> <name>: writes rules/<name>.json and prints what it found, what boards here
 * can't carry yet, and what the licence asks. o: { source, licence, force }.
 */
export async function cloneBoard(ref, name, o = {}) {
  if (!ref || !/^[a-z][a-z0-9_]*$/.test(name || ''))
    throw new Error(
      'usage: cad clone <board.kicad_pcb | GitHub link> <name> [--source <link>] [--licence <licence>] [--force]  (name: lower case, digits and _)',
    );
  refusePrinterAsSetName(name, "a board's rule set");
  const to = path.join(wsRoot(), 'rules', `${name}.json`);
  // never written through a link, a dangling one included (own-files.mjs): the rule set and the models' folder are
  // held to the guard before anything is fetched or written
  checkDesign(to);
  if (!o.noModels) checkDesign(path.join(wsRoot(), 'models'), { folder: true });
  if (fs.existsSync(to) && !o.force) throw new Error(`rules/${name}.json already exists (--force to replace it)`);
  const { fromKicadPcb, clone, learnPlacement, wrlMesh, stepBounds } = await pcbEngine();
  if (!learnPlacement) throw new Error('cad clone needs @rulecad/pcb 0.3.8 or later: npm install @rulecad/pcb@latest');
  const got = await fetchBoard(ref, o);
  const circuit = fromKicadPcb(got.text);
  circuit.source = {
    ...circuit.source,
    from: got.source,
    ...(got.commit ? { commit: got.commit } : {}),
    read: today(),
  };
  circuit.placement = learnPlacement(circuit); // which small parts stay by which pins: edit max to be stricter or freer
  const modelNotes = [];
  if (!o.noModels && wrlMesh) circuit.models = await fetchModels(circuit, got, { wrlMesh, stepBounds }, modelNotes);
  const extra = {
    kind: 'derived',
    source: got.source,
    ...(got.licence ? { licence: got.licence } : {}),
    checked: today(),
  };
  const rule = (value, unit, text) => ({ value, ...(unit ? { unit } : {}), rule: text, ...extra });
  const rules = {
    width: rule(circuit.width, 'mm', "The source board's width, across its outline"),
    height: rule(circuit.height, 'mm', "The source board's height, across its outline"),
    layers: rule(circuit.layers, null, `Copper layers on the source board (${circuit.copper.join(', ')})`),
  };
  if (circuit.thickness) rules.thickness = rule(circuit.thickness, 'mm', "The source board's thickness");
  const doc = `Cloned from ${got.source} by cad clone: the circuit of a published board (its parts, pads, nets, planes and outline), for @rulecad/pcb's clone() to redraw by rules.${got.licence ? ` Licence: ${got.licence}.` : ' Licence unknown: find it before sharing anything made from this.'}${reciprocal(got.licence) ? ' Boards made from it must be shared under the same licence, with their design files.' : ''}`;
  writeDesign(
    to,
    `${JSON.stringify({ _doc: doc, name, ...(got.licence ? { licence: got.licence } : {}), rules, circuit }, null, 1)}\n`,
  );

  const nets = Object.keys(circuit.nets).length,
    planes = Object.keys(circuit.planes);
  console.log(
    `made ${path.relative(process.cwd(), to)}: ${circuit.parts.length} parts, ${nets} nets, ${circuit.width} × ${circuit.height} mm, ${circuit.layers} copper layers${planes.length ? `, planes ${planes.join(' ')}` : ''}`,
  );
  console.log(`  from ${got.source}`);
  console.log(
    `  placement: ${circuit.placement.length} small parts kept near the pins they serve (circuit.placement: edit max to change how near)`,
  );
  if (circuit.models) {
    const all = Object.values(circuit.models),
      boxes = all.filter((m) => m.box).length;
    console.log(
      `  3D models: ${all.length - boxes} as meshes (in models/), ${boxes} as boxes the size of the part${all.some((m) => /no licence/.test(m.size_only || '')) ? ' (some have no licence: only their size is used)' : ''}`,
    );
  }
  for (const n of modelNotes) console.log(`  note: ${n}`);
  if (!circuit.outline) console.log("  note: the outline isn't one closed shape: designs get its bounds");
  for (const n of clone(circuit).notes) console.log(`  note: ${n}`);
  if (!got.licence)
    console.log("  ! no licence given (--licence): find the source's licence before sharing anything made from it");
  else if (limiting(got.licence))
    console.log(`  ! licence "${got.licence}" limits what you may make from this: read it before using the circuit`);
  else if (reciprocal(got.licence))
    console.log(
      `  ! licence "${got.licence}" is reciprocal: boards made from this must be shared under it too, with their design files. Keep this rule set apart from rules under other licences`,
    );
  console.log(
    `  use it in a board: clone(v.${name}.circuit) from @rulecad/pcb gives the parts and nets, each where the source put it`,
  );
  return { to, circuit };
}
