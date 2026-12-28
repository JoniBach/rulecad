// Node's host: the core's file work on Node's file system, and what only Node can do for it (host.mjs says what a host
// is). It is the host in Node unless a program or a test sets another (package.json "imports" leads '#default-host'
// here in Node, and to lib/web/no-host.mjs in a browser, so a page's bundle holds none of this). Programs import it
// from @rulecad/cad/host-node.
//   runDesign(request): a design run in the sandbox, another process that can't write files, start programs or reach
//   the network (sandbox.mjs's runSandboxed, whose request this is), where the design is on the disc
//   runMemoryDesign(request, { root, files }): the same for a design of a workspace held in memory (memoryHost): its
//   project's files copied from memory into a temporary folder for the sandbox to read, and removed after
//   loadModule(file), importsOf(file): a design's module loaded in this process, for a trusted design
//   (design-imports.mjs), and the files of its project it imported
//   hashFile(file, most): a file's SHA-256, read from the disc a piece at a time
//   kitFile(spec): where a file of the kit's packages is ('@rulecad/rules/x1c.json'), cad's own by '@rulecad/cad/…'
//   moduleUrl(spec): the URL a design's import of a package names, for a design loaded from its text (memoryHost)
//   resolveFrom(spec, from), lookupPaths(name, from): where a package is installed, as a module at `from` finds it
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CadError } from './errors.mjs';
import { designPlace } from './design-place.mjs';

/** The cad package's own folder, as Node finds it. */
const TOOL = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const CAD = '@rulecad/cad';
const req = createRequire(import.meta.url);
const fileUrl = (f) => (String(f).startsWith('file:') ? String(f) : pathToFileURL(f).href); // (a path or a file URL)
const refused = (f, code, why) => Object.assign(new Error(`${f} ${why}`), { code });

// The folder of node_modules the tool finds JSCAD in: a copy of a project in memory reaches its packages through it
function toolModules() {
  for (let d = path.dirname(req.resolve('@jscad/modeling')); path.dirname(d) !== d; d = path.dirname(d))
    if (path.basename(d) === 'node_modules') return d;
  return null;
}

/**
 * Run a design of a workspace held in memory in the sandbox: its project's files (`files`, by absolute path, under
 * `root`) are copied into a new temporary folder, with a link to the tool's packages, run there by runDesign, and the
 * folder removed after. A design outside the projects folder is refused (code design.place) before anything is copied.
 * @param {any} request sandbox.mjs runSandboxed's request (d: the design) @param {{ root: string, files: Map<string, string> }} memory
 */
async function runMemoryDesign(request, { root, files }) {
  const { d } = request;
  // (its project, the folder copied: <root>/projects/<project>, from <project>/objects/<name>.js; anywhere else is
  // refused by the build before it gets here, and by the sandbox in the copy, issue #792)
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
    for (const [f, text] of files)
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
}

/**
 * The SHA-256 of a file on the disc (hex) and how many bytes it holds, read a piece at a time, so a large file never
 * sits in memory whole, and opened without waiting, so a named pipe (a FIFO, which waits for a writer that never
 * comes) is refused at once, with code ENOTFILE; a folder is refused with code EISDIR, and a file of more than `most`
 * bytes with code EFBIG.
 * @param {string} file @param {number} most @returns {{ hash: string, size: number }}
 */
function hashFile(file, most) {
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

/** Node's file system, and the sandbox, threads and module loading only Node has. */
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
  runMemoryDesign,
  hashFile,
  /** @param {string} spec @returns {string} */
  kitFile: (spec) =>
    spec === CAD || spec.startsWith(`${CAD}/`)
      ? path.join(TOOL, spec.slice(CAD.length))
      : fileURLToPath(import.meta.resolve(spec)),
  /** @param {string} spec @returns {string} */
  moduleUrl: (spec) => pathToFileURL(req.resolve(spec)).href,
  /** @param {string} spec @param {string} from @returns {string} */
  resolveFrom: (spec, from) => createRequire(fileUrl(from)).resolve(spec),
  /** @param {string} name @param {string} from @returns {string[]} */
  lookupPaths: (name, from) => createRequire(fileUrl(from)).resolve.paths(name) ?? [],
};

/** The host in Node unless another is set (host.mjs useHost): Node's own. */
export const defaultHost = nodeHost;
