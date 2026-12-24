// The files cad makes for the user (issue #706): the prints, kits, sheets, step files and wiring sheets in exports/, and
// the pictures, drawings, reports and players in .preview/. All of them are written, copied in and removed here, and
// test/output-writes.test.mjs holds every file of lib/ and bin/ to that.
//
// A workspace cloned from someone else may bring an exports/ or a .preview/ of its own, and a link there (either
// folder, a project's folder in it, a kit's folder, one of the files) would have an ordinary command write outside the
// workspace: cad export overwrite a file of the user's elsewhere with a 3MF, or cad kit remove a folder elsewhere with
// all in it before writing the kit again. So, as for .cache/ and .versions/ (cache-file.mjs notOwn), a file is written
// only where it and every folder on its way down from the workspace are a plain file and plain folders, or not there
// yet; written whole beside its place and renamed over it; and a file or folder is removed only where the folders
// above it are plain. A link found is refused aloud, named, and nothing is written or removed.
//
// The pictures other programs write themselves (headless Chrome's screenshot, @rulecad/pcb's board pictures) are
// made in a temporary folder outside the workspace and then put in place here, so that the other program never
// writes into the workspace at all (madeElsewhere).
//
// A file outside the workspace is written as it is named: only a path the user gave (cad wires --out) is ever one.
//
// The design files cad makes among the workspace's own (projects/, rules/, models/: issue #707) are written here too,
// below, under the same rule (writeDesign, checkDesign, removeDesign, copyDesignFolder; refused as design.link).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { notOwn, writeOwnFile, removeOwnFolder } from './cache-file.mjs';
import { wsRoot } from './workspace.mjs';
import { CadError } from './errors.mjs';
import { host, nodeHost, writesInMemory } from './host.mjs';

/**
 * The error for a link (or something else that is not cad's own plain file or folder) on the way to a file cad makes:
 * code output.link, naming it and saying what to do. Thrown, never returned.
 * @param {string} bad what notOwn found @returns {never}
 */
export function outputRefused(bad) {
  const name = path.relative(wsRoot(), bad) || bad;
  throw new CadError(
    'output.link',
    `${name} is a link (or not a plain folder or file of this workspace's own: a file with a second name elsewhere, say), so cad did not write or remove anything through it: it could lead outside this workspace (${wsRoot()}). What cad makes goes in exports/ and .preview/, and cad makes it again whenever it is asked: look at where the link leads, then remove ${name} (a folder of the workspace's own is made in its place) and run the command again`,
    { file: bad },
  );
}

// A folder's real path (every link on its way followed, its letters as the disc has them), or null where it is not there
const real = (dir) => {
  try {
    return fs.realpathSync.native(dir);
  } catch {
    return null;
  }
};

/**
 * `file` as a path under the workspace as cad names it (WS), when it lies inside the workspace, else null. A path the
 * user gave (cad wires --out) can name the workspace another way than WS does: through a link above it (/var and
 * /private/var on macOS, $CAD_WORKSPACE set through one), or in other letters on a disc that does not tell them apart.
 * Such a path is still inside, and is written only through plain folders: so where it does not start with WS, the
 * folders above it are looked at for the one that really is the workspace, and the rest of the path is put under WS.
 * (A link below that folder, exports/ say, is followed by no one here: notOwn finds it under WS and refuses it.)
 * @param {string} file @returns {string | null}
 */
function inside(file) {
  const abs = path.resolve(file),
    top = path.resolve(wsRoot());
  if (abs.startsWith(top + path.sep)) return abs;
  const ws = real(top);
  if (ws == null) return null;
  for (let p = path.dirname(abs); ; p = path.dirname(p)) {
    if (real(p) === ws) return path.join(top, path.relative(p, abs));
    if (p === path.dirname(p)) return null;
  }
}

// `file` under the workspace, for a workspace in memory: by its path alone (nothing on disk names it another way)
function inMemory(file) {
  const abs = path.resolve(file);
  return abs.startsWith(path.resolve(wsRoot()) + path.sep) ? abs : null;
}

/**
 * Whether `file` lies inside the workspace, however it is named (through a link above the workspace, or in other
 * letters on a disc that does not tell them apart): see inside, above.
 * @param {string} file @returns {boolean}
 */
export const inWorkspace = (file) => inside(file) !== null;

/**
 * Write a file cad makes for the user (a 3MF, a sheet, a picture, a report): whole, never through a link, inside the
 * workspace (writeOwnFile; a link on the way is refused aloud by outputRefused and nothing is written). A file outside
 * the workspace, which only a path the user named can be, is written as it is.
 * @param {string} file @param {string | Uint8Array} data
 */
export function writeOutput(file, data) {
  const own = inside(file);
  if (!own) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    return;
  }
  writeOwnFile(own, /** @type {any} */ (data), outputRefused); // (writeOwnFile writes text or bytes alike)
}

/**
 * Copy the file `from` (read as it is) to `to`, written as writeOutput writes.
 * @param {string} from @param {string} to
 */
export function copyOutput(from, to) {
  writeOutput(to, fs.readFileSync(from));
}

/**
 * Remove a file cad made, if it is there, only where it is a plain file and the folders above it up to the workspace
 * are plain folders (notOwn): else refused aloud (outputRefused) and nothing removed, a link included (removing it
 * would remove only the link, but a link there is not cad's, and is said, as writeOutput says it).
 * @param {string} file
 */
export function removeOutput(file) {
  const own = inside(file);
  if (own) {
    const bad = notOwn(own, wsRoot());
    if (bad) outputRefused(bad);
  }
  fs.rmSync(own || file, { force: true });
}

/**
 * Remove a folder cad made (a kit's) and all in it, only where it and the folders above it are plain folders:
 * else refused aloud and nothing removed (cache-file.mjs removeOwnFolder).
 * @param {string} dir
 */
export function removeOutputFolder(dir) {
  removeOwnFolder(dir, outputRefused);
}

/**
 * Remove the files in `dir` whose names start with `start` and end with `end` (the sheets of an assembly's beams, its
 * jigs), only where `dir` and the folders above it are plain folders: else refused aloud and nothing removed.
 * @param {string} dir @param {string} start @param {string} end
 */
export function removeOutputsNamed(dir, start, end) {
  const bad = notOwn(dir, wsRoot(), { folder: true });
  if (bad) outputRefused(bad);
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) if (f.startsWith(start) && f.endsWith(end)) removeOutput(path.join(dir, f));
}

/**
 * A file another program writes itself (a board's picture by @rulecad/pcb), made in a new temporary folder outside
 * the workspace and then put in place at `to` by writeOutput: `make` is given the file to write there. Where `to`
 * can't be written (a link on its way) that is said before the program is started.
 * @param {string} to @param {(file: string) => Promise<unknown> | unknown} make @returns {Promise<string>} `to`
 */
export async function madeElsewhere(to, make) {
  const own = inside(to);
  if (own) {
    const bad = notOwn(own, wsRoot());
    if (bad) outputRefused(bad);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-made-'));
  try {
    const made = path.join(dir, path.basename(to));
    await make(made);
    takeOutput(made, to);
    return to;
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      /* (a program that made it may still hold it a moment: the system clears its temporary folder) */
    }
  }
}

/**
 * Put a file another program made, outside the workspace (`made`: in a temporary folder of cad's own), in place at
 * `to`, written as writeOutput writes.
 * @param {string} made @param {string} to
 */
export function takeOutput(made, to) {
  writeOutput(to, fs.readFileSync(made));
}

// ---------- design files (issue #707) ----------
// The files cad makes or rewrites among the workspace's own designs: a new object or project (cad new), a new assembly,
// a keyboard layout (cad import-kle), an assembly's plates (cad plates), a cloned board's rule set and its models
// (cad clone), a measured rule set and outline (cad measure), a figure written into a rule set (cad measured), the
// coupons project (cad coupons). Reading them is already refused through a link (workspace.mjs ownFile, #580); they
// are written here under the same rule as the outputs above: only where the file and every folder on its way down from
// the workspace are a plain file (not a link, nor a file with a second name elsewhere) and plain folders, or not there
// yet; written whole beside its place and renamed over it. A link found is refused aloud (designRefused), named, and
// nothing is written. A design file is always inside the workspace: one named outside it is refused the same way.
// They are written through the host (host.mjs), so that the edits (lib/edit.mjs) run on a workspace in memory too: on
// Node's file system as above; on a host of another kind (memoryHost) through its writeText and remove, the file
// still held to the workspace. A workspace in memory has nothing on disk to follow, so its files are not looked at for
// links on disk only where the host writes to memory alone (host.mjs writesInMemory: memoryHost's own writers, not a
// host that only calls itself 'memory', nor one made from memoryHost that saves to disk too); on any other host they
// are, before its writeText or remove is called.
const ownHost = () => host.writeText === nodeHost.writeText;

/**
 * The error for a link (or something else that is not the workspace's own plain file or folder) on the way to a design
 * file cad makes: code design.link, naming it and saying what to do. Thrown, never returned.
 * @param {string} bad what notOwn found @returns {never}
 */
export function designRefused(bad) {
  const rel = path.relative(wsRoot(), bad),
    out = !rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel);
  if (out)
    throw new CadError(
      'design.link',
      `${bad} is outside this workspace (${wsRoot()}), so cad did not write anything there: the designs it makes go in the workspace's own projects/, rules/ and models/`,
      { file: bad },
    );
  throw new CadError(
    'design.link',
    `${rel} is a link (or not a plain folder or file of this workspace's own: a file with a second name elsewhere, say), so cad did not write, replace or remove anything through it: it could lead outside this workspace (${wsRoot()}). Look at where it leads; then make ${rel} a plain folder or file of the workspace's own (copy in what you mean to keep, and remove the link) and run the command again`,
    { file: bad },
  );
}

/**
 * Hold a design file (or, with `folder`, a folder) that is about to be written to the guard, before anything is: it
 * and the folders above it up to the workspace are a plain file and plain folders, or not there yet (notOwn); else
 * refused aloud (designRefused). For a command that writes several files, so that one link refuses them all before the
 * first is written. `refuse`: what says the refusal (designRefused, unless said: rules.mjs insideWorkspace has its own).
 * @param {string} file @param {{ folder?: boolean, refuse?: (bad: string) => never }} [options]
 * @returns {string} the file, named under the workspace as cad names it
 */
export function checkDesign(file, { folder = false, refuse = designRefused } = {}) {
  const memory = writesInMemory(),
    own = memory ? inMemory(file) : inside(file);
  if (!own) refuse(path.resolve(file));
  if (memory) return own;
  const bad = notOwn(own, wsRoot(), { folder });
  if (bad) refuse(bad);
  return own;
}

/**
 * Write a design file: whole, never through a link, inside the workspace (writeOwnFile: a link on the way is refused
 * aloud by designRefused and nothing is written).
 * @param {string} file @param {string | Uint8Array} data
 */
export function writeDesign(file, data) {
  if (!ownHost()) return void host.writeText(checkDesign(file), /** @type {any} */ (data));
  writeOwnFile(checkDesign(file), /** @type {any} */ (data), designRefused);
}

/**
 * Remove a design file cad made (a plate that is going), if it is there, only where it is a plain file and the folders
 * above it are plain folders: else refused aloud and nothing removed.
 * @param {string} file
 */
export function removeDesign(file) {
  host.remove(checkDesign(file)); // (Node's: a file only, never a folder, and nothing where there is none)
}

/**
 * Copy the folder `from` (the kit's own: a template) and all in it to `to`, a new folder of the workspace's: `to` and
 * the folders above it are held to the guard before anything is copied, and each file is written by writeDesign.
 * @param {string} from @param {string} to
 */
export function copyDesignFolder(from, to) {
  checkDesign(to, { folder: true });
  const files = fs
    .readdirSync(from, { recursive: true })
    .map(String)
    .filter((f) => fs.statSync(path.join(from, f)).isFile());
  for (const f of files) checkDesign(path.join(to, f));
  for (const f of files) writeDesign(path.join(to, f), fs.readFileSync(path.join(from, f)));
}
