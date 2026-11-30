// A design run in the tool's own process (a trusted workspace's), loaded so that the files it imports are known and
// never stale. Node keeps every module it has loaded for as long as the process runs, by its URL: a design is loaded
// by a URL that changes with its text, but a helper it imports ('./box.js') would be found by its plain URL and so kept
// as first loaded, however it is edited after (a live view runs for hours). So an import hook marks each file a design
// reaches by a path (not a package) with the design's load: `?rulecad-design=<token>`, the token a hash of the design's
// text and of the files it imported the last time. Edit a helper and the token changes, so the design and its helpers
// are loaded afresh. The hook notes those files too, for the build's cache (design.mjs): the tool learns them by
// importing a module the hook makes up, which works the same whether the hook runs in this thread or, on older Node,
// in a worker of its own.
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as nodeModule from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MARK = 'rulecad-design',
  LIST = 'rulecad-imports:'; // `${LIST}${token}?n=<count>`: the files a load imported, as a module of the hook's making

// ---- the hook (in this thread, or in the hooks' worker on older Node) ----
const imported = new Map(); // token -> Set of file: URLs
const tokenOf = (url) => {
  if (!url?.startsWith('file:')) return null;
  return new URL(url).searchParams.get(MARK);
};
const byPath = (spec) =>
  spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('/') || spec.startsWith('file:');
function mark(spec, context, r) {
  const token = tokenOf(context.parentURL);
  if (!token || !byPath(spec) || !r.url.startsWith('file:')) return r;
  const u = new URL(r.url);
  if (u.pathname.split('/').some((s) => s.toLowerCase() === 'node_modules')) return r; // (a package's file: left as it is)
  const plain = new URL(u.href);
  plain.search = plain.hash = '';
  if (!imported.has(token)) imported.set(token, new Set());
  imported.get(token).add(plain.href);
  u.searchParams.set(MARK, token);
  return { ...r, url: u.href };
}
/** The import hook's resolve, in this thread (module.registerHooks). */
export function resolveHook(spec, context, next) {
  if (spec.startsWith(LIST)) return { url: spec, shortCircuit: true };
  return mark(spec, context, next(spec, context));
}
/** The import hook's resolve, in a worker (module.register). */
export async function resolve(spec, context, next) {
  if (spec.startsWith(LIST)) return { url: spec, shortCircuit: true };
  return mark(spec, context, await next(spec, context));
}
/** The import hook's load, in this thread: the made-up module that lists a load's files. */
export function loadHook(url, context, next) {
  if (!url.startsWith(LIST)) return next(url, context);
  const token = url.slice(LIST.length).split('?')[0];
  return {
    format: 'module',
    source: `export default ${JSON.stringify([...(imported.get(token) || [])])};`,
    shortCircuit: true,
  };
}
/** The import hook's load, in a worker. */
export async function load(url, context, next) {
  return loadHook(url, context, next);
}

// ---- the tool's side ----
let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  if (nodeModule.registerHooks) nodeModule.registerHooks({ resolve: resolveHook, load: loadHook });
  else nodeModule.register(import.meta.url);
}
// For each design file: the token it was last loaded by and the files that load imported (paths)
const loads = new Map();
let asked = 0;
const textOf = (f) => {
  try {
    return fs.readFileSync(f, 'utf8');
  } catch {
    return '\u0000missing';
  }
};

// The files a load has imported so far, as the hook noted them (absolute paths)
const listed = async (token) =>
  (await import(`${LIST}${token}?n=${asked++}`)).default.map((u) => fileURLToPath(u)).sort();

/**
 * A design's module, loaded afresh when it or a file it imports has changed since its last load here.
 * @param {string} file the design's .js
 * @returns {Promise<any>} the module
 */
export async function loadDesign(file) {
  hook();
  const last = loads.get(file);
  // (after a load that failed, a fresh token whatever the files say: Node keeps a failed load's error by its URL too,
  // and the fault may have been a file that wasn't there, which no text of the last load's files shows)
  const token = crypto
    .createHash('sha256')
    .update(
      JSON.stringify([textOf(file), ...(last?.imports || []).map((f) => [f, textOf(f)]), last?.failed ? asked : null]),
    )
    .digest('hex')
    .slice(0, 32);
  if (last?.token === token && !last.failed) return import(last.url);
  const url = new URL(pathToFileURL(file).href);
  url.searchParams.set(MARK, token);
  try {
    const module = await import(url.href);
    loads.set(file, { token, url: url.href, imports: await listed(token) });
    return module;
  } catch (e) {
    loads.set(file, { token, url: url.href, imports: await listed(token), failed: true });
    throw e;
  }
}

/**
 * The files of its own (not a package's) a design has imported since it was loaded, its main's own imports included:
 * absolute paths. Asked after main has run.
 * @param {string} file the design's .js
 * @returns {Promise<string[]>}
 */
export async function importsOf(file) {
  const last = loads.get(file);
  if (!last) return [];
  last.imports = await listed(last.token);
  return last.imports;
}
