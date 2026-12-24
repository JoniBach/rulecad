// The host: how the core reads and writes, so it runs on more than Node's file system. The core (resolve, build,
// check) does its file work through `host`; the CLI uses Node's (the default). A test, or later a browser, swaps in
// another with useHost: memoryHost(files) keeps a workspace in memory, reading anything outside it (the tool's
// packages, the published rule sets) from disk.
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
//   a temporary folder for the sandbox to read, and removes it after. A host without runDesign runs a design only when
//   the caller trusts it (build's { trusted: true }).
import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { CadError } from './errors.mjs';
import { designPlace } from './design-place.mjs';

/** Node's file system. */
export const nodeHost = {
  name: 'node',
  exists: (f) => fs.existsSync(f),
  readText: (f) => fs.readFileSync(f, 'utf8'),
  readBytes: (f) => fs.readFileSync(f),
  writeText: (f, text) => {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  },
  list: (d) => (fs.existsSync(d) ? fs.readdirSync(d) : []),
  mtime: (f) => fs.statSync(f).mtimeMs,
  size: (f) => fs.statSync(f).size,
  remove: (f) => fs.rmSync(f, { force: true }),
  touch: (f) => {
    const now = new Date();
    fs.utimesSync(f, now, now);
  },
  loadModule: async (f) => (await import('./design-imports.mjs')).loadDesign(path.resolve(f)), // (its import hook is set up only when a design is first run here)
  importsOf: async (f) => (await import('./design-imports.mjs')).importsOf(path.resolve(f)),
  runDesign: (request) => import('./sandbox.mjs').then((s) => s.runSandboxed(request)), // (loaded when first used: sandbox.mjs reads the workspace, which reads through this host)
};

// The host a call is served by: the host of the workspace it runs in (workspace.mjs openWorkspace and withWorkspace,
// carried through every await of the call by an AsyncLocalStorage), else the process's own (useHost's, Node's unless a
// test or a browser sets another). Two workspaces open in one process, each with its own host, so never share one.
const scope = new AsyncLocalStorage();
let current = nodeHost;
const inUse = () => scope.getStore()?.host ?? current;
/** The host the core uses now: the workspace's own, inside withWorkspace; else the process's (useHost). */
export const host = new Proxy({}, { get: (_, k) => inUse()[k] });
/**
 * The host object itself that `host` serves now (the workspace's own, else the process's).
 * @returns {typeof nodeHost}
 */
export const hostInUse = () => inUse();
/**
 * The process's own host, as useHost last set it: what a call outside any workspace's scope is served by.
 * @returns {typeof nodeHost}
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
/** Use another host (until the returned function is called). @param {Partial<typeof nodeHost>} h @returns {() => void} */
export function useHost(h) {
  const before = current;
  current = { ...nodeHost, ...h };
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
 * whatever it holds. Node's file system reads it a piece at a time, so a large file never sits in memory whole, and
 * opens it without waiting, so a named pipe (a FIFO, which waits for a writer that never comes) is refused at once,
 * with code ENOTFILE; a folder is refused with code EISDIR, and a file of more than `most` bytes with code EFBIG.
 * @param {string} f @param {number} [most] @returns {{ hash: string, size: number }}
 */
export function hashOwnFile(f, most = Infinity) {
  const file = guard(f);
  if (host.readBytes !== nodeHost.readBytes) {
    const b = host.readBytes ? host.readBytes(file) : host.readText(file),
      size = Buffer.byteLength(b);
    if (size > most) throw refused(file, 'EFBIG', `holds more than ${most} bytes`);
    return { hash: crypto.createHash('sha256').update(b).digest('hex'), size };
  }
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
  try {
    const s = fs.fstatSync(fd);
    if (s.isDirectory()) throw refused(file, 'EISDIR', 'is a folder');
    if (!s.isFile()) throw refused(file, 'ENOTFILE', 'is neither a file nor a folder');
    if (s.size > most) throw refused(file, 'EFBIG', `holds more than ${most} bytes`);
    const h = crypto.createHash('sha256'),
      buf = Buffer.allocUnsafe(Math.min(1 << 20, Math.max(1, s.size)));
    let size = 0;
    for (let got; (got = fs.readSync(fd, buf, 0, buf.length, null)) > 0;) {
      size += got;
      if (size > most) throw refused(file, 'EFBIG', `holds more than ${most} bytes`);
      h.update(buf.subarray(0, got));
    }
    return { hash: h.digest('hex'), size };
  } finally {
    fs.closeSync(fd);
  }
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

// The folder of node_modules the tool finds JSCAD in: a copy of a project in memory reaches its packages through it
function toolModules() {
  for (
    let d = path.dirname(createRequire(import.meta.url).resolve('@jscad/modeling'));
    path.dirname(d) !== d;
    d = path.dirname(d)
  )
    if (path.basename(d) === 'node_modules') return d;
  return null;
}

// Whether `f` is the folder `root` or lies inside it, by whole folder names: /root2 is not inside /root, as it was when
// this compared the start of the two names (a workspace in memory at /rulecad-memory then read and wrote the files of
// /rulecad-memory2 as its own). On macOS and Windows, whose discs do not tell capitals from small letters (nor, on
// macOS, an accented letter written whole from one written as a letter and a mark: é and e with a combining accent), a
// path that differs from root only so counts as inside too: it is then looked up in memory, where it is not, rather
// than read from the disc, where it could be a file of the folder root names (issue #500).
const FOLDS = process.platform === 'darwin' || process.platform === 'win32';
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
 * A workspace in memory: { [path]: text } under root. Reads outside root come from disk (the tool, its rule sets);
 * writes stay in memory. A design module is loaded from its text, its imports of @jscad/modeling and @rulecad/shapes
 * pointed at the installed packages, when it runs in the tool's process (trusted); otherwise runDesign copies its
 * project's files into a temporary folder, with a link to the tool's packages, and runs it in the sandbox from there.
 * @param {Record<string, string>} files paths relative to root @param {{ root?: string }} [options]
 */
export function memoryHost(files = {}, { root = '/rulecad-memory' } = {}) {
  root = path.resolve(root); // (given with a trailing slash, or ../ in it: the one folder)
  const mem = new Map(Object.entries(files).map(([k, v]) => [path.resolve(root, k), v])),
    times = new Map();
  const inside = (f) => insideRoot(root, f);
  const tick = () => Date.now() + times.size;
  const req = createRequire(import.meta.url);
  const bare = (spec) => pathToFileURL(req.resolve(spec)).href;
  const writeText = (f, text) => {
      mem.set(path.resolve(f), text);
      times.set(path.resolve(f), tick());
    },
    remove = (f) => {
      mem.delete(path.resolve(f));
    };
  MEMORY_WRITERS.add(writeText);
  MEMORY_WRITERS.add(remove);
  return {
    name: 'memory',
    root,
    files: mem,
    exists: (f) =>
      inside(f)
        ? mem.has(path.resolve(f)) || [...mem.keys()].some((k) => k.startsWith(path.resolve(f) + path.sep))
        : fs.existsSync(f),
    readText: (f) => {
      if (!inside(f)) return fs.readFileSync(f, 'utf8');
      const t = mem.get(path.resolve(f));
      if (t == null) throw Object.assign(new Error(`ENOENT: no such file, '${f}'`), { code: 'ENOENT' });
      return t;
    },
    readBytes: (f) => {
      if (!inside(f)) return fs.readFileSync(f);
      const t = mem.get(path.resolve(f));
      if (t == null) throw Object.assign(new Error(`ENOENT: no such file, '${f}'`), { code: 'ENOENT' });
      return Buffer.from(t, 'utf8');
    },
    writeText,
    list: (d) => {
      if (!inside(d)) return fs.existsSync(d) ? fs.readdirSync(d) : [];
      const p = path.resolve(d) + path.sep;
      return [
        ...new Set([...mem.keys()].filter((k) => k.startsWith(p)).map((k) => k.slice(p.length).split(path.sep)[0])),
      ];
    },
    mtime: (f) => (inside(f) ? times.get(path.resolve(f)) || 0 : fs.statSync(f).mtimeMs),
    size: (f) => (inside(f) ? Buffer.byteLength(mem.get(path.resolve(f)) ?? '', 'utf8') : fs.statSync(f).size),
    remove,
    touch: (f) => {
      times.set(path.resolve(f), tick());
    },
    loadModule: (f) => {
      const src = (inside(f) ? mem.get(path.resolve(f)) : fs.readFileSync(f, 'utf8')).replace(
        /from\s+'(@jscad\/modeling|@rulecad\/shapes)'/g,
        (_, s) => `from '${bare(s)}'`,
      );
      return import(`data:text/javascript;base64,${Buffer.from(src).toString('base64')}`);
    },
    importsOf: async () => [], // (a module loaded from its text can't import a file of its project)
    runDesign: async (request) => {
      const { d } = request;
      if (!inside(d.js)) return nodeHost.runDesign(request); // (a design on disk runs where it is)
      // (its project, the folder copied: <root>/projects/<project>, from <project>/objects/<name>.js; anywhere else
      // is refused by the build before it gets here, and by the sandbox in the copy, issue #792)
      const place = designPlace(d.js, (f) => f === path.resolve(root, 'projects'));
      if (!place)
        throw new CadError(
          'design.place',
          `${d.js} is not in a project's objects folder, so the design isn't run: a design file belongs in its project's objects folder, as projects/<project>/objects/<name>.js with its .json beside it`,
          { file: d.js },
        );
      const project = place.dir;
      const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-memory-design-')));
      try {
        const copy = path.join(tmp, 'projects', path.basename(project));
        for (const [f, text] of mem)
          if (f.startsWith(project + path.sep)) {
            const to = path.join(copy, path.relative(project, f));
            fs.mkdirSync(path.dirname(to), { recursive: true });
            fs.writeFileSync(to, text);
          }
        fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ type: 'module' }));
        const modules = toolModules();
        if (modules) fs.symlinkSync(modules, path.join(tmp, 'node_modules'), 'junction');
        return await nodeHost.runDesign({
          ...request,
          d: { ...d, js: path.join(copy, path.relative(project, path.resolve(d.js))) },
          read: [...(request.read || []), tmp],
        });
      } finally {
        try {
          fs.unlinkSync(path.join(tmp, 'node_modules'));
        } catch {
          // (the link was never made, or is gone already: the folder is removed whole below)
        }
        fs.rmSync(tmp, { recursive: true, force: true });
      } // (the link first, on its own: never a walk into the tool's packages)
    },
  };
}
