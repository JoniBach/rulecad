// The host: how the core reads and writes, so it runs on more than Node's file system. The core (resolve, build,
// check) does its file work through `host`; the command uses Node's (lib/host-node.mjs, the default in Node), a page in
// a browser one of its own (lib/web/no-host.mjs holds nothing until it sets one). Another is set with useHost, or given
// to one workspace (workspace.mjs openWorkspace): memoryHost(files) keeps a workspace in memory, reading anything
// outside it (the tool's packages, the published rule sets) through the host it is given as `outside` (Node's, in Node).
// This module itself uses nothing of Node's, so it loads in a browser (test/browser-core.test.mjs).
//   host.exists(file)  host.readText(file)  host.writeText(file, text)  host.list(dir)  host.mtime(file)  host.size(file)
//   host.readBytes(file): optional, a file's bytes (for a hash of a file that may not be text; text where a host has none:
//   hashOwnFile)
//   host.remove(file)  host.touch(file)  host.loadModule(file): a design's module (its main), for a design run in the
//   tool's own process (a trusted one), loaded afresh when it or a file it imports has changed (design-imports.mjs)
//   host.importsOf(file): a promise of the files of its own (not a package's) the design has imported since its last
//   loadModule, as absolute paths, asked after its main has run, for the build's cache to follow
//   host.runDesign(request): run a design in the sandbox, another process that can't write files, start programs or
//   reach the network (sandbox.mjs's runSandboxed, whose request this is). build() uses it for every design it doesn't
//   run in its own process, a board's too, so a host for a browser or an editor's server never runs a design's code in
//   the server itself. Node's host runs the design where it is; memoryHost copies the design's project from memory into
//   a temporary folder for the sandbox to read, and removes it after (Node's runMemoryDesign). A host without runDesign
//   (a page's: a browser has no sandbox) runs a design only when the caller trusts it (build's { trusted: true }).
//   host.kitFile(spec): where the host finds a file of the kit's packages, by its name as an import names it
//   ('@rulecad/rules/x1c.json', '@rulecad/cad/schemas/object.schema.json'), for the core to read through the host:
//   Node's where Node resolves it; a page's at /node_modules/<spec> unless its host says otherwise
//   host.moduleUrl(spec): the URL a design loaded from its text imports a package by ('@jscad/modeling'), where the host
//   knows one (Node's); else the import is left for the page's import map
//   host.resolveFrom(spec, from), host.lookupPaths(name, from): where a package is installed, as a module at `from`
//   finds it (Node's require.resolve and its paths), for the salts worked out from the kit's sources (design.mjs);
//   Node's alone
// A host given in part takes the rest from the default (useHost, openWorkspace): never, though, Node's ways to run,
// load or hash a design from the disc unless it reads the disc as Node's host does (over, below), so a host that reads
// a workspace of its own never has a design of the same name on the disc run in its place.
import { AsyncLocalStorage } from '#async-hooks';
import crypto from '#crypto';
import path from '#path';
import { defaultHost } from '#default-host';
import { CadError } from './errors.mjs';
import { utf8Length, utf8Bytes, toBase64 } from './bytes.mjs';

/**
 * A host: how the core reads and writes a workspace (above). The default's (Node's, or a page's) where a host is given
 * in part.
 * @typedef {{ name: string, root?: string, exists: (f: string) => boolean, readText: (f: string) => string,
 *   readBytes?: (f: string) => Uint8Array | string, writeText: (f: string, text: string) => void,
 *   list: (d: string) => string[], mtime: (f: string) => number, size: (f: string) => number,
 *   remove: (f: string) => void, touch: (f: string) => void, loadModule?: (f: string) => Promise<any>,
 *   importsOf?: (f: string) => Promise<string[]>, runDesign?: (request: any) => Promise<any>,
 *   runMemoryDesign?: (request: any, memory: { root: string, files: Map<string, string> }) => Promise<any>,
 *   hashFile?: (f: string, most: number) => { hash: string, size: number }, kitFile?: (spec: string) => string,
 *   moduleUrl?: (spec: string) => string, resolveFrom?: (spec: string, from: string) => string,
 *   lookupPaths?: (name: string, from: string) => string[], files?: Map<string, string> }} Host
 */

/** The host in use where none is set: Node's file system in Node (host-node.mjs), none in a browser. */
export { defaultHost };

// What a design is run, loaded or hashed by straight from the disc: only for a host that reads files as the default
// does (or that gives its own). A host that reads a workspace of its own (in memory, an editor's buffers) and took
// these from Node's would have the sandbox run the design file on the disc, not the text the host holds.
const FROM_DISC = ['runDesign', 'runMemoryDesign', 'loadModule', 'importsOf', 'hashFile'];
const READS = ['exists', 'readText', 'readBytes', 'list'];
/**
 * A host given in part, completed from the default host: what it leaves out is the default's, but for the ways to run,
 * load and hash a design from the disc (runDesign, runMemoryDesign, loadModule, importsOf, hashFile), which it takes
 * only where it reads files as the default does (its exists, readText, readBytes and list are the default's own). Such
 * a host is not named 'node' either, even if it says so: it is named 'custom' unless it gives a name of its own.
 * @param {Partial<Host>} h @returns {Host}
 */
export function over(h) {
  if (h === defaultHost) return defaultHost;
  const whole = /** @type {any} */ ({ ...defaultHost, ...h });
  const readsTheDisc = READS.every((k) => whole[k] === /** @type {any} */ (defaultHost)[k]);
  if (readsTheDisc) return whole;
  for (const k of FROM_DISC) if (!Object.hasOwn(h, k)) delete whole[k];
  // (nor Node's name: the core takes a host named 'node' for Node's file system, with its trust list and sandbox)
  if (whole.name === 'node') whole.name = 'custom';
  return whole;
}

// The host a call is served by: the host of the workspace it runs in (workspace.mjs openWorkspace and withWorkspace,
// carried through every await of the call by an AsyncLocalStorage), else the process's own (useHost's, Node's unless a
// test or a browser sets another). Two workspaces open in one process, each with its own host, so never share one.
const scope = new AsyncLocalStorage();
let current = /** @type {Host} */ (defaultHost);
const inUse = () => scope.getStore()?.host ?? current;
/** The host the core uses now: the workspace's own, inside withWorkspace; else the process's (useHost). */
export const host = new Proxy({}, { get: (_, k) => inUse()[k] });
/**
 * The host object itself that `host` serves now (the workspace's own, else the process's).
 * @returns {Host}
 */
export const hostInUse = () => inUse();
/**
 * The process's own host, as useHost last set it: what a call outside any workspace's scope is served by.
 * @returns {Host}
 */
export const processHost = () => current;
/**
 * Run `fn` with `ws` as the workspace in use (workspace.mjs withWorkspace, which is what code outside this module
 * calls): `host`, and every reader of the workspace, then serve that workspace, through every await of the call.
 * @template T @param {{ host: object }} ws @param {() => T} fn @returns {T}
 */
export const inScope = (ws, fn) => scope.run(ws, fn);
/** The workspace a call runs in (inScope), or undefined outside one. @returns {{ host: object } | undefined} */
export const scoped = () => scope.getStore();
/**
 * Use another host (until the returned function is called): what it leaves out is the default host's (over).
 * @param {Partial<Host>} h @returns {() => void}
 */
export function useHost(h) {
  const before = current;
  current = over(h);
  return () => {
    current = before;
  };
}

// The writers of memoryHost's workspaces (its writeText and remove), each a function made for one workspace in memory.
// A host keeps its files in memory, with nothing on disk for a link to lead out of, only where both are these very
// functions: not where it only calls itself 'memory', nor where a host made from one writes to disk too (an editor
// that saves each file as well): those are held to the guard against links as Node's own (own-files.mjs checkDesign).
const MEMORY_WRITERS = new WeakSet();
/**
 * Whether the host now in use writes only to a workspace in memory: its writeText and remove are memoryHost's own,
 * whatever it is named. Where it does, the files it writes are not looked at on disk for links.
 * @returns {boolean}
 */
export const writesInMemory = () => {
  const h = inUse();
  return MEMORY_WRITERS.has(h.writeText) && MEMORY_WRITERS.has(h.remove);
};

// What a file is checked by before readJson reads it: workspace.mjs sets this to its ownFile, so that a JSON file of the
// workspace (a rule set, a project, a design, an assembly) is read only where it really is inside the workspace, never
// through a link to a file elsewhere. (Set from there: this module is what workspace.mjs reads its own files with.)
let guard = (f) => f;
/**
 * Check every file readJson reads with this first: it returns the file to read, or throws.
 * @param {(f: string) => string} check
 */
export function guardReads(check) {
  guard = check;
}

/**
 * A text file, read through the host, checked first as readJson checks it: a file of the workspace (a rule set, a
 * design's code) only where it really is inside the workspace. For readers that hash or show the text as it is.
 * @param {string} f
 */
export const readOwnText = (f) => host.readText(guard(f));
const refused = (f, code, why) => Object.assign(new Error(`${f} ${why}`), { code });
/**
 * The SHA-256 of a file's bytes (hex) and how many there are, read through the host and checked first as readOwnText
 * checks it (a host that keeps only text, as a workspace in memory does, gives its text). For readers that hash a file
 * whatever it holds. Node's file system reads it a piece at a time (host-node.mjs hashFile), so a large file never sits
 * in memory whole, and opens it without waiting, so a named pipe (a FIFO, which waits for a writer that never comes) is
 * refused at once, with code ENOTFILE; a folder is refused with code EISDIR, and a file of more than `most` bytes with
 * code EFBIG.
 * @param {string} f @param {number} [most] @returns {{ hash: string, size: number }}
 */
export function hashOwnFile(f, most = Infinity) {
  const file = guard(f),
    h = inUse();
  if (h.hashFile) return h.hashFile(file, most);
  // (its size first, where the host can say it: a host given in part reads with Node's readBytes, which would take a
  // file of a gigabyte into memory whole before it was refused; one whose size can't be told is read, and measured)
  let told;
  try {
    told = h.size?.(file);
  } catch {
    told = undefined;
  }
  if (told > most) throw refused(file, 'EFBIG', `holds more than ${most} bytes`);
  const b = h.readBytes ? h.readBytes(file) : h.readText(file),
    size = typeof b === 'string' ? utf8Length(b) : b.byteLength;
  if (size > most) throw refused(file, 'EFBIG', `holds more than ${most} bytes`);
  return { hash: crypto.createHash('sha256').update(b).digest('hex'), size };
}

/**
 * Whether a cache file is there to be read: a file of the workspace's .cache/ only where it really is inside the
 * workspace. A cloned workspace may hold a .cache/ of its own, and a kept build or stage there that is a link to a file
 * elsewhere would be read as the tool's own and shown, or handed to a design: such a file is a miss, made afresh (and
 * not written through the link: cache-file.mjs writeCacheFile).
 * @param {string} f
 */
export function cached(f) {
  try {
    guard(f);
  } catch (e) {
    if (e.code === 'workspace.outside') return false;
    throw e;
  }
  return host.exists(f);
}

/** A JSON file, read through the host. One that doesn't parse is named, with where it stops. @param {string} f */
export function readJson(f) {
  const text = readOwnText(f);
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new CadError('json', `not valid JSON: ${e.message}`, { file: f, cause: e });
  }
}

// Whether `f` is the folder `root` or lies inside it, by whole folder names: /root2 is not inside /root, as it was when
// this compared the start of the two names (a workspace in memory at /rulecad-memory then read and wrote the files of
// /rulecad-memory2 as its own). On macOS and Windows, whose discs do not tell capitals from small letters (nor, on
// macOS, an accented letter written whole from one written as a letter and a mark: é and e with a combining accent), a
// path that differs from root only so counts as inside too: it is then looked up in memory, where it is not, rather
// than read from the disc, where it could be a file of the folder root names (issue #500).
const FOLDS = ['darwin', 'win32'].includes(globalThis.process?.platform);
/**
 * Whether `f` is `root` or lies inside it, comparing whole folder names (capitals and accents' spelling aside on macOS
 * and Windows).
 * @param {string} root @param {string} f @returns {boolean}
 */
export function insideRoot(root, f) {
  const fold = (p) => (FOLDS ? p.normalize('NFC').toLowerCase() : p);
  const rel = path.relative(fold(path.resolve(root)), fold(path.resolve(f)));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/**
 * A workspace in memory: { [path]: text } under root. Reads outside root go to `outside` (the tool, its rule sets: Node's
 * file system in Node unless said; in a browser, a host of the page's that holds them); writes stay in memory. A design
 * module is loaded from its text, its imports of @jscad/modeling and @rulecad/shapes pointed at the URLs `modules`
 * gives, else those `outside` knows (Node's: the installed packages), else left for the page's import map, when it runs
 * in the tool's process (trusted). Otherwise, where `outside` can run one from memory (Node's runMemoryDesign), its
 * project's files are copied into a temporary folder, with a link to the tool's packages, and it runs in the sandbox
 * from there; a host whose `outside` can't (a page's) has no runDesign, and runs a design only when trusted.
 * @param {Record<string, string>} files paths relative to root
 * @param {{ root?: string, outside?: Partial<Host>, modules?: Record<string, string> }} [options]
 * @returns {Host & { root: string, files: Map<string, string> }}
 */
export function memoryHost(files = {}, { root = '/rulecad-memory', outside = defaultHost, modules = {} } = {}) {
  root = path.resolve(root); // (given with a trailing slash, or ../ in it: the one folder)
  const out = over(outside);
  const mem = new Map(Object.entries(files).map(([k, v]) => [path.resolve(root, k), v])),
    times = new Map();
  const inside = (f) => insideRoot(root, f);
  const tick = () => Date.now() + times.size;
  const urlOf = (spec) => modules[spec] ?? out.moduleUrl?.(spec);
  const missing = (f) => Object.assign(new Error(`ENOENT: no such file, '${f}'`), { code: 'ENOENT' });
  const writeText = (f, text) => {
      mem.set(path.resolve(f), text);
      times.set(path.resolve(f), tick());
    },
    remove = (f) => {
      mem.delete(path.resolve(f));
    };
  MEMORY_WRITERS.add(writeText);
  MEMORY_WRITERS.add(remove);
  const h = {
    name: 'memory',
    root,
    files: mem,
    exists: (f) =>
      inside(f)
        ? mem.has(path.resolve(f)) || [...mem.keys()].some((k) => k.startsWith(path.resolve(f) + path.sep))
        : out.exists(f),
    readText: (f) => {
      if (!inside(f)) return out.readText(f);
      const t = mem.get(path.resolve(f));
      if (t == null) throw missing(f);
      return t;
    },
    readBytes: (f) => {
      if (!inside(f)) return out.readBytes ? out.readBytes(f) : out.readText(f);
      const t = mem.get(path.resolve(f));
      if (t == null) throw missing(f);
      return utf8Bytes(t);
    },
    writeText,
    list: (d) => {
      if (!inside(d)) return out.list(d);
      const p = path.resolve(d) + path.sep;
      return [
        ...new Set([...mem.keys()].filter((k) => k.startsWith(p)).map((k) => k.slice(p.length).split(path.sep)[0])),
      ];
    },
    mtime: (f) => (inside(f) ? times.get(path.resolve(f)) || 0 : out.mtime(f)),
    size: (f) => (inside(f) ? utf8Length(mem.get(path.resolve(f)) ?? '') : out.size(f)),
    remove,
    touch: (f) => {
      times.set(path.resolve(f), tick());
    },
    loadModule: (f) => {
      const src = (inside(f) ? mem.get(path.resolve(f)) : out.readText(f)).replace(
        /from\s+'(@jscad\/modeling|@rulecad\/shapes)'/g,
        (whole, s) => (urlOf(s) ? `from '${urlOf(s)}'` : whole),
      );
      return import(`data:text/javascript;base64,${toBase64(src)}`);
    },
    importsOf: async () => [], // (a module loaded from its text can't import a file of its project)
    // (where the kit's packages are: the outside host's to say)
    ...Object.fromEntries(KIT.filter((k) => out[k]).map((k) => [k, out[k]])),
  };
  // (run in the sandbox only where the host outside can run a design from memory: Node's; a design outside the
  // workspace, named by its path on the disc, runs where it is)
  if (out.runMemoryDesign && out.runDesign) {
    const fromMemory = out.runMemoryDesign,
      onDisc = out.runDesign;
    /** @type {any} */ (h).runDesign = async (request) =>
      inside(request.d.js) ? fromMemory(request, { root, files: mem }) : onDisc(request);
  }
  return h;
}

const KIT = ['kitFile', 'moduleUrl', 'resolveFrom', 'lookupPaths'];
const cannotFind = (spec) =>
  new CadError(
    'host.packages',
    `this host can't look up where ${spec} is installed: work that needs to (a salt worked out from the kit's sources, a package's version) runs with Node's host`,
  );
/**
 * The file `spec` names as a module at `from` finds it (Node's require.resolve from there), through the host in use.
 * @param {string} spec @param {string} from a file (a package.json, or a module) @returns {string}
 */
export function resolveFrom(spec, from) {
  const h = inUse();
  if (!h.resolveFrom) throw cannotFind(spec);
  return h.resolveFrom(spec, from);
}
/**
 * The folders a module at `from` looks for package `name` in, nearest first (Node's require.resolve.paths), through the
 * host in use; none where the host can't look.
 * @param {string} name @param {string} from @returns {string[]}
 */
export const lookupPaths = (name, from) => inUse().lookupPaths?.(name, from) ?? [];

/**
 * Where the host in use finds a file of the kit's packages, by its name as an import names it ('@rulecad/rules/x1c.json',
 * '@rulecad/cad/schemas/object.schema.json'): its kitFile's answer, else /node_modules/<spec>, where a page puts them.
 * @param {string} spec @returns {string}
 */
export const kitFile = (spec) => inUse().kitFile?.(spec) ?? path.join('/node_modules', spec);

// (each host's own: two hosts may hold two copies of the kit)
const kitJson = new WeakMap();
/**
 * A JSON file of the kit's packages ('@rulecad/rules/pla.json'), read through the host in use the first time it is
 * asked for, and kept: the kit's files don't change under a run.
 * @param {string} spec @returns {any}
 */
export function readKitJson(spec) {
  const h = inUse();
  let kept = kitJson.get(h);
  if (!kept) kitJson.set(h, (kept = new Map()));
  if (!kept.has(spec)) kept.set(spec, JSON.parse(h.readText(kitFile(spec))));
  return kept.get(spec);
}
