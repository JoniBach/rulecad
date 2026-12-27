// The sandbox's import hook: code in the design's project may import the packages in ALLOWED (the one list, kept in
// sandbox-allowed.mjs with the names each may be imported by, which docs/running-designs.md, AGENTS.md and sandbox.mjs
// follow, and test/sandbox-docs.test.mjs holds them to) and files of its own project, nothing else (no node: modules:
// no files, network or processes). The tool's own modules are free.
// Where Node has module.registerHooks (22.15 on) the hook runs in the design's own thread and sees require() as well as
// import; before that it runs in a worker and sees only import. A CommonJS file has the CommonJS loader itself to hand
// (module.constructor, require.cache), which can load Node's own modules past any hook: so no file of the project is
// loaded as CommonJS (.cjs, or a .js file Node reads as CommonJS), on every Node. A design and its files are ES modules
// (import and export), as docs/running-designs.md says. The runner (sandbox-run.mjs) shuts the CommonJS loader to Node's own
// modules as well, before the design loads, for any other way to it (test/sandbox-loader.test.mjs tries them).
// An allowed package is named plainly and must lead inside that package: '@jscad/modeling/../../graceful-fs' would
// otherwise climb out of it to any file of the workspace, and a file outside the project isn't held to these rules.
// One of the kit's own packages is imported only by the names the list gives it ('@rulecad/fea', '@rulecad/fea/frame'):
// a module of it that needs Node's own modules or starts a thread ('@rulecad/fea/threads', '@rulecad/fea/worker') is
// refused by its name, and again by the file the name led to.
import fs from 'node:fs';
import path from 'node:path';
import { builtinModules } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ALLOWED, MAY_IMPORT, namesOf, leftOut } from './sandbox-allowed.mjs';

// (Not @rulecad/pcb: a board design reaches the board engine as v.pcb, which the runner loads as the tool's own
// module. The engine imports Node's modules, which a package a design may import may not, and the permission model
// holds it to reads only.)
/**
 * The only modules of Node's own the sandbox loads, for the tool's code (a design gets none): what the tool's packages
 * use as they run (Manifold's loader asks for fs, path and url; a board's engine for crypto) and others like them,
 * none of which reaches the network, another program, a worker or another loader. Every other module of Node's (net,
 * http, dns, tls, tty, child_process, worker_threads, vm, inspector and the rest) is refused to every caller, by this
 * hook and by the runner's lock on the CommonJS loader (sandbox-lock.mjs): before Node 25 that is what keeps the
 * network shut, whatever way round the rest a design finds.
 */
export const QUIET = new Set(
  (
    'assert assert/strict buffer console constants crypto events fs fs/promises os path path/posix path/win32 ' +
    'perf_hooks process punycode querystring readline readline/promises stream stream/consumers stream/promises ' +
    'stream/web string_decoder timers timers/promises url util util/types zlib'
  ).split(' '),
);
// Where these hooks run in the design's own thread (module.registerHooks), the design can change String.prototype,
// Set.prototype and the like for everyone: what decides which of Node's modules load, and whether code is the
// design's, uses functions taken here, before any design runs, and lists of its own.
const call = Reflect.apply,
  startsWith = String.prototype.startsWith,
  slice = String.prototype.slice,
  indexOf = String.prototype.indexOf,
  toLowerCase = String.prototype.toLowerCase,
  writeSync = fs.writeSync,
  bytesOf = Buffer.from,
  has = Set.prototype.has,
  QUIET_NOW = new Set(QUIET),
  NODES = new Set(builtinModules);
const endsWith = String.prototype.endsWith,
  lastIndexOf = String.prototype.lastIndexOf,
  normalize = String.prototype.normalize,
  toUpperCase = String.prototype.toUpperCase,
  decode = decodeURIComponent,
  URLOf = URL,
  hrefOf = Object.getOwnPropertyDescriptor(URL.prototype, 'href').get;
const bare = (spec) => (call(startsWith, spec, ['node:']) ? call(slice, spec, [5]) : spec);
/** Whether spec names a module of Node's own (with or without "node:"). @param {string} spec */
export const isNodes = (spec) =>
  typeof spec === 'string' && (call(startsWith, spec, ['node:']) || call(has, NODES, [spec]));
/** Whether spec names one of Node's own modules the sandbox loads for the tool (QUIET). @param {string} spec */
export const quiet = (spec) => typeof spec === 'string' && call(has, QUIET_NOW, [bare(spec)]);
const within = (url, folder) => typeof url === 'string' && !!folder && call(startsWith, url, [folder]);

// The packages a design may import, by name: the hook's one list, as the documents give it (sandbox-allowed.mjs)
export { ALLOWED };

// Each allowed package's real folder, as the tool itself finds it (from its entry up to the package.json of that
// name: exports may hide that file), found once; null where the tool can't find the package
function home(name) {
  try {
    for (let d = path.dirname(fileURLToPath(import.meta.resolve(name))); path.dirname(d) !== d; d = path.dirname(d)) {
      const pj = path.join(d, 'package.json');
      if (fs.existsSync(pj) && JSON.parse(fs.readFileSync(pj, 'utf8')).name === name)
        return pathToFileURL(fs.realpathSync(d) + path.sep).href;
    }
  } catch {
    /* not where the tool can find it */
  }
  return null;
}

// What a file of each package may import by name: the allowed packages and what its package.json says it depends on
function needs(url) {
  try {
    const j = JSON.parse(fs.readFileSync(new URL('package.json', url), 'utf8'));
    return [
      ...ALLOWED,
      ...['dependencies', 'peerDependencies', 'optionalDependencies'].flatMap((k) => Object.keys(j[k] || {})),
    ];
  } catch {
    return ALLOWED;
  }
}

/**
 * Each allowed package's real folder (a file: URL ending in a slash), or null where the tool can't find it. Found in
 * the tool's own thread: older Node runs these hooks in a worker, where import.meta.resolve can't find packages, so
 * the preload works them out and hands them over.
 * @returns {Record<string, string | null>}
 */
export const homesOf = () => Object.fromEntries(ALLOWED.map((a) => [a, home(a)]));

/**
 * The module each name of the kit's packages a design may import leads to, as the tool itself finds it: file: URLs,
 * as Node's own look-up gives them. A name of a package the tool can't find is left out (its import is refused: it
 * leads nowhere the tool knows). Found in the tool's own thread, with the packages' folders (homesOf).
 * @returns {string[]}
 */
export const filesOf = () =>
  ALLOWED.flatMap((a) => namesOf(a) ?? []).flatMap((spec) => {
    try {
      return [import.meta.resolve(spec)];
    } catch {
      return []; // (not where the tool can find it)
    }
  });

let project = '',
  homes = {},
  deps = {},
  whole = [],
  named = new Set();
// The files of its own project the design imported (file: URLs, without a query), for the build's cache: a kept build
// holds while each of them reads as it did (design.mjs). The runner asks for them by importing IMPORTED, a module these
// hooks make up, which works the same whether they run in the runner's thread or in a worker of their own (older Node).
const imported = new Set();
/** The name the runner imports to learn which of its project's files the design imported (a list of file: URLs). */
export const IMPORTED = 'rulecad-imports:list';
/**
 * The file descriptor the hooks write their notes on: one for each file of the project the design reached, its URL and
 * a NUL ("\0"), on a pipe of its own that the tool reads (sandbox.mjs, issue #745). The list above goes in the reply,
 * which the design can change (it runs in the same thread as the runner, and can wrap JSON.stringify); and what the
 * design writes to stdout goes down the reply's pipe, where a note could be framed so that it read as something else.
 * The design has no way to this one (it gets no node: module, and process.stdout and stderr are file descriptors 1 and
 * 2): it can neither write a note nor take one back. Each is written before the file is loaded, with functions taken
 * before any design runs, and an import whose note can't be written fails.
 */
export const NOTES_FD = 3;
// (only a URL under the project, without its query, and not in a node_modules folder there: a package kept in the
// project changes with an install, as the tool's own do. A folder or file named node_modules, by the whole name, as
// noted below, importsIn and designCode take it: a file whose name only holds the word, xnode_modules.js, is the
// design's own, and one left out of the notes was kept out of what a sandboxed design's stages are kept for, issue #746)
function tell(url) {
  if (typeof url !== 'string' || !project || !within(url, project)) return;
  const q = call(indexOf, url, ['?']),
    h = call(indexOf, url, ['#']),
    end = q >= 0 && (h < 0 || q < h) ? q : h >= 0 ? h : url.length; // (no array or loop: what a design can change)
  const u = call(slice, url, [0, end]);
  if (call(indexOf, call(toLowerCase, `/${call(slice, u, [project.length])}/`, []), ['/node_modules/']) >= 0) return;
  const b = call(bytesOf, Buffer, [`${u}\0`]);
  // (all of it: a pipe may take part of a write, or none while it is full, as the tool reads it)
  for (let n = 0, tries = 0; n < b.length;) {
    try {
      n += call(writeSync, fs, [NOTES_FD, b, n]);
      tries = 0;
    } catch (e) {
      if (e?.code !== 'EAGAIN' || ++tries > 1e6) throw e;
    }
  }
}
/**
 * Set the hooks up: the design's project (a file: URL ending in a slash) and, from the preload, the packages' folders
 * and the modules their names lead to.
 * @param {{ project?: string, homes?: Record<string, string | null>, files?: string[] }} [data]
 */
export async function initialize(data) {
  project = data?.project || '';
  homes = data?.homes || homesOf();
  deps = Object.fromEntries(ALLOWED.filter((a) => homes[a]).map((a) => [a, needs(homes[a])]));
  // What an import by name may lead to outside the project: any file of a package allowed whole (JSCAD), by its
  // folder, and of the kit's packages only the modules their names lead to. Kept as a list and a set of the hook's
  // own, read with functions taken before any design runs (handed, below).
  whole = ALLOWED.filter((a) => !MAY_IMPORT[a] && homes[a]).map((a) => homes[a]);
  named = new Set(data?.files || filesOf());
}

const deny = (spec, why) =>
  Object.assign(new Error(`designs can't import "${spec}": ${why}`), { code: 'design.sandbox' });

// The files cad writes in a project's assemblies/ folder itself (assemblies/<name>.json: its assemblies, and the plates
// it packs) are not a design's to import: a sandboxed design's kept build takes them by name alone, not what they hold
// (design-reads.mjs projectDigest), so a plate packed again does not make every part's build new, and that holds only
// while no design can read one. (Nor through a package it imports: the WASM those load, which a design could otherwise
// lead to another file, is loaded before it runs, sandbox-run.mjs, issue #779.) (Whether one is there is in the key, by
// its name: so a way to tell that, which only Node's own look-up answers, as a package's main naming such a file,
// builds the design again when one appears.) So an import whose path in the project is assemblies/<a .json name>, or
// leads through one, is refused before Node looks for the file (the same whether or not it is there), and again once
// Node has found where an import leads (a package's own main may name such a file). The folder's other files, a
// node_modules folder and code there, stay the design's, and in the key. The names are taken as any disk may take
// them, on every system (a project may be on a Windows disk plugged into a Mac or Linux machine, whose short names
// those systems find too): case ignored, trailing dots and spaces dropped (Windows), a stream ("kit.json:x" or
// "kit.json::$DATA") taken by the name before its ":", and a name shaped as a short name (at most 8 letters with a "~"
// and a number at the end, then at most 3: "ASSEMB~1", "KIT~1.JSO") taken as maybe either. An ordinary name with a
// "~" or ":" in it ("data~v2", "my~helper.js") is not refused. A folder named only with dots and spaces is refused
// outright. Only functions taken before any design runs are used, and no array: a design may change what the rest of
// the hook uses.
const plainFold = (s) => {
  let t = call(normalize, s, ['NFKC']);
  let n = t.length;
  while (n > 0 && (t[n - 1] === '.' || t[n - 1] === ' ')) n--;
  return call(slice, t, [0, n]);
};
// (the name before a stream's ":", folded)
const streamFold = (s) => {
  const colon = call(indexOf, s, [':']);
  return plainFold(colon >= 0 ? call(slice, s, [0, colon]) : s);
};
// The part after the dot of a name shaped as a Windows short name ('' where it has none), or null where it is not one
const shortExt = (t) => {
  const dot = call(lastIndexOf, t, ['.']),
    base = dot >= 0 ? call(slice, t, [0, dot]) : t,
    ext = dot >= 0 ? call(slice, t, [dot + 1]) : '',
    tilde = call(lastIndexOf, base, ['~']);
  if (base.length > 8 || ext.length > 3 || tilde < 1 || tilde === base.length - 1) return null;
  for (let i = tilde + 1; i < base.length; i++) if (!(base[i] >= '0' && base[i] <= '9')) return null;
  return ext;
};
const same = (t, lower) =>
  call(toLowerCase, t, []) === lower || call(toLowerCase, call(toUpperCase, t, []), []) === lower;
// Whether the name s is, or may be on some disk, plainly that name ('plain') or another name for it ('other'), or not ('')
const isAssemblies = (s) => {
  const t = streamFold(s);
  return same(t, 'assemblies') ? 'plain' : shortExt(t) === '' ? 'other' : '';
};
const isJsonName = (s) => {
  const t = streamFold(s);
  if (
    call(endsWith, call(toLowerCase, t, []), ['.json']) ||
    call(endsWith, call(toLowerCase, call(toUpperCase, t, []), []), ['.json'])
  )
    return 'plain';
  const ext = shortExt(t);
  return ext !== null && same(ext, 'jso') ? 'other' : '';
};
// Why the file: URL `url` of the project may not be imported (cad's own file, or an odd folder name), or ''
function ownWrite(url) {
  if (!within(url, project)) return '';
  let rest = call(slice, url, [project.length]);
  const q = call(indexOf, rest, ['?']),
    h = call(indexOf, rest, ['#']),
    end = q >= 0 && (h < 0 || q < h) ? q : h >= 0 ? h : rest.length;
  rest = call(slice, rest, [0, end]);
  let first = null,
    seen = 0;
  for (let at = 0; at <= rest.length;) {
    let next = call(indexOf, rest, ['/', at]);
    if (next < 0) next = rest.length;
    let seg = call(slice, rest, [at, next]);
    at = next + 1;
    if (seg === '') continue; // (an empty folder name: the disk passes over it)
    try {
      seg = decode(seg);
    } catch {
      return 'its path is not a plain name';
    }
    // (a NUL ends the name where Node's look-up hands it to the disk, so it would look for less than the hook reads;
    // a slash written as %2F or %5C Node refuses itself, whether or not the file is there)
    if (call(indexOf, seg, ['\0']) >= 0 || call(indexOf, seg, ['/']) >= 0 || call(indexOf, seg, ['\\']) >= 0)
      return 'its path holds a NUL, or a slash written as %2F or %5C, which no file name holds';
    if (plainFold(seg) === '') return 'a folder of its path is named only with dots or spaces';
    seen++;
    if (seen === 1) first = seg;
    else if (seen === 2) {
      const folder = isAssemblies(first),
        file = folder ? isJsonName(seg) : '';
      if (folder && file)
        return `it ${folder === 'plain' && file === 'plain' ? 'is' : 'may be, on some disks, another name for'} one of the assembly and plate files cad writes there itself (a .json file directly in the project's assemblies folder), which no design may read: move what it needs to a file of its own`;
    }
  }
  return '';
}
function notOwnWrite(spec, url) {
  const why = typeof url === 'string' ? ownWrite(url) : '';
  if (why) throw deny(spec, why);
}
// (before Node looks for a file a design names by a path or a URL: where it would be, as Node works it out. A design
// may have changed String.prototype.startsWith, which the rest of the hook uses: the functions here are the hook's own)
// A path that leads out of the project as cad spells it (its real folder, as the hooks were given it) is refused here
// too, before Node looks, though Node would find it is outside once it had looked, for that look itself tells the design
// whether the file is there: the project's own folder in other capitals (a case-insensitive disk takes them for the
// same), or a link elsewhere in the workspace that leads back into the project. So what Node looks for is a plain path
// inside the project, one the hook reads as Node does.
function notOwnWriteSpec(spec, context) {
  if (typeof spec !== 'string') return;
  let url;
  try {
    url = call(hrefOf, new URLOf(spec), []); // (a whole URL)
  } catch {
    if (!(call(startsWith, spec, ['./']) || call(startsWith, spec, ['../']) || call(startsWith, spec, ['/']))) return;
    try {
      url = call(hrefOf, new URLOf(spec, context.parentURL), []);
    } catch {
      return; // (no URL: Node refuses it itself)
    }
  }
  if (!within(url, project)) throw deny(spec, 'it is outside the project');
  notOwnWrite(spec, url);
}

// The same check, for in-thread hooks (synchronous) and worker hooks (async). (IMPORTED only after the check: a design
// that imports it by name is refused, as any name that isn't an allowed package is.)
export function resolveHook(spec, context, next) {
  const fromDesign = check(spec, context);
  if (spec === IMPORTED) return { url: IMPORTED, shortCircuit: true };
  if (fromDesign) notOwnWriteSpec(spec, context);
  const r = next(spec, context);
  if (fromDesign) notOwnWrite(spec, r?.url);
  return fromDesign ? noted(spec, after(spec, r)) : inPackage(spec, context, r);
}
export async function resolve(spec, context, next) {
  const fromDesign = check(spec, context);
  if (spec === IMPORTED) return { url: IMPORTED, shortCircuit: true };
  if (fromDesign) notOwnWriteSpec(spec, context);
  const r = await next(spec, context);
  if (fromDesign) notOwnWrite(spec, r?.url);
  return fromDesign ? noted(spec, after(spec, r)) : inPackage(spec, context, r);
}
/** The import hook's load, in this thread: IMPORTED's text, the list as it stands (the runner imports it once, after
 * the design's main has run); any other module as Node loads it, but a file of the project that is CommonJS. */
export function loadHook(url, context, next) {
  if (url !== IMPORTED) tell(url); // (before it is read: a note that can't be written stops the import)
  return url === IMPORTED
    ? { format: 'module', source: `export default ${JSON.stringify([...imported])};`, shortCircuit: true }
    : notCommonJS(url, next(url, context));
}
/** The import hook's load, in a worker (older Node): as loadHook. */
export async function load(url, context, next) {
  if (url === IMPORTED) return loadHook(url, context);
  tell(url);
  return notCommonJS(url, await next(url, context));
}
// A file of the project that Node would run as CommonJS (format 'commonjs', or 'commonjs-typescript' for a .cts) is
// refused before it runs: it would have module.constructor, the CommonJS loader, which hands out Node's own modules
// whatever this hook says. (A package kept in the project's node_modules is the project's too, and held the same.)
function notCommonJS(url, r) {
  if (within(url, project) && typeof r?.format === 'string' && call(startsWith, r.format, ['commonjs'])) {
    const file = fileURLToPath(url.replace(/[?#].*$/, ''));
    throw Object.assign(
      new Error(
        `designs can't load ${file}: it is a CommonJS file (require and module.exports), and a design's files are ES modules (import and export). In the sandbox a CommonJS file could reach Node's own modules, so none is loaded. Write it with import and export (a .js file in a workspace whose package.json says "type": "module", or a .mjs file)`,
      ),
      { code: 'design.sandbox' },
    );
  }
  return r;
}
// A file of the project the design reached by a relative path is noted (a package's copy kept in the project's
// node_modules is not the design's own code: it changes with an install, as the tool's packages do)
function noted(spec, r) {
  tell(r?.url); // (the tool's own list: every file of the project, however it was named)
  if (isRelative(spec) && r.url.startsWith(project)) {
    const u = new URL(r.url);
    if (!u.pathname.split('/').some((s) => s.toLowerCase() === 'node_modules')) {
      u.search = '';
      u.hash = '';
      imported.add(u.href);
    }
  }
  return r;
}
// A design may reach any file of an allowed package, and such a file isn't the design's, so it is free of the rules
// above: one that imports something the package doesn't depend on would hand that to the design. @jscad/modeling's
// own tests require('ava'), and an "ava" the workspace installs (a file: dependency, say) may do anything. So a file
// of an allowed package (not of a package kept in its node_modules) may import only the allowed packages, what its
// package.json depends on, and its own files.
const packageAt = (url) =>
  ALLOWED.find(
    (a) =>
      homes[a] &&
      url?.startsWith(homes[a]) &&
      !url
        .slice(homes[a].length)
        .split('/')
        .some((s) => s.toLowerCase() === 'node_modules'),
  );
// (before Node looks for a name, and after it finds a relative file)
function packageCheck(spec, context) {
  const name = packageAt(context.parentURL);
  if (
    name &&
    !isRelative(spec) &&
    (spec.startsWith('node:') ||
      builtinModules.includes(spec) ||
      !deps[name].some((d) => spec === d || spec.startsWith(`${d}/`)))
  ) {
    throw deny(
      spec,
      `${fileURLToPath(context.parentURL)} would import it, and its package ${name} doesn't depend on it (a design may use a package's own files, not the tools its tests use)`,
    );
  }
}
function inPackage(spec, context, r) {
  const name = isRelative(spec) && packageAt(context.parentURL);
  if (name && !r.url.startsWith(homes[name]))
    throw deny(spec, `${fileURLToPath(context.parentURL)} would reach outside its package, ${name}`);
  return r;
}
const isRelative = (spec) => spec.startsWith('./') || spec.startsWith('../');
const packageOf = (spec) => ALLOWED.find((a) => spec === a || spec.startsWith(`${a}/`));
// A design's own files are its project's. A path that leaves it is refused wherever it leads: into the workspace's
// node_modules, say, where any package may be. An allowed package must lead into its own folder, the one the tool
// uses, or a copy in the project: not through a link out of the project to some other folder of the same name.
const after = (spec, r) => {
  if (isRelative(spec)) {
    if (!within(r.url, project)) throw deny(spec, 'it is outside the project');
    return r;
  }
  if (within(r.url, project)) return r; // (a copy kept in the project: the design's own code, held as its files are)
  const name = packageOf(spec),
    inside = homes[name];
  if (!within(r.url, inside)) {
    const to = r.url.startsWith('file:') ? fileURLToPath(r.url) : r.url;
    const own = inside ? ` (${fileURLToPath(inside)})` : '';
    throw deny(
      spec,
      `it leads outside the package ${name}, to ${to}. A design may use only the copy rulecad itself uses${own} or one inside its project: if the workspace installs another copy, give it the version rulecad uses (npm ls ${name} lists the copies)`,
    );
  }
  // (the wall behind the check of the name: by the file alone, whatever the design made of the name's own check)
  if (!handed(r.url)) throw deny(spec, `it leads to a module of ${name} that no design may import: ${onlyNames(name)}`);
  return r;
};
// Whether the file an import by name led to, outside the project, is one a design may be handed: any file of a package
// allowed whole (JSCAD) that is not in a node_modules folder inside it (another package), or the module one of the
// kit's allowed names leads to. A design shares String.prototype, Array.prototype and the rest with the hook where it
// runs in the design's thread, and may have changed what the check of the name (check, below) uses, so that
// '@rulecad/fea/threads', or a package that is on no list, passed for a name on the list. This reads the file's URL
// alone (without a query), with functions taken before any design ran, a loop by index and a set of the hook's own:
// nothing a design can change.
function handed(url) {
  if (typeof url !== 'string') return false;
  for (let i = 0; i < whole.length; i++)
    if (within(url, whole[i])) {
      const rest = call(toLowerCase, call(slice, url, [whole[i].length - 1]), []); // (from the folder's last slash)
      return call(indexOf, rest, ['/node_modules/']) < 0;
    }
  const q = call(indexOf, url, ['?']),
    h = call(indexOf, url, ['#']),
    end = q >= 0 && (h < 0 || q < h) ? q : h >= 0 ? h : url.length;
  return call(has, named, [call(slice, url, [0, end])]);
}
// The names a design may import one of the kit's packages by, as a sentence for a refusal
const onlyNames = (name) => `of ${name} a design may import only ${(namesOf(name) ?? [name]).join(', ')}`;
// A file inside a package is named plainly: no '.' or '..' among the folders, no backslash, no %-encoded letters, and
// never in the package's own node_modules (another package, which may read files: a nested graceful-fs, say). Windows
// drops a name's trailing dots and spaces and knows NODE_M~1 for node_modules, so those spellings are refused too.
const odd = (s) => {
  const t = s.replace(/[. ]+$/, '').toLowerCase();
  return t === '' || t === 'node_modules' || s.includes('~');
};
const climbs = (spec, name) =>
  /[\\%]/.test(spec) ||
  (spec !== name &&
    spec
      .slice(name.length + 1)
      .split('/')
      .some(odd));
// Everything under the project is the design's code, a node_modules folder there included
function check(spec, context) {
  const fromDesign = within(context.parentURL, project);
  // (whoever imports it: code of the design's that has worked its way to the CommonJS loader can make a module that
  // says it is a file of the tool's, sandbox-lock.mjs says how, so the tool's own code is held to the same list)
  if (!fromDesign && isNodes(spec) && !quiet(spec) && bare(spec) !== 'module')
    throw deny(
      spec,
      "in the sandbox none of Node's own modules that reach the network, other programs or workers is loaded",
    );
  if (!fromDesign) packageCheck(spec, context);
  if (fromDesign) {
    if (isNodes(spec)) throw deny(spec, 'a design only makes shapes (no files, network or programs)');
    if (!isRelative(spec)) {
      const name = packageOf(spec);
      if (!name) throw deny(spec, `only ${ALLOWED.join(', ')} and files in its project${leftOut(spec)}`);
      if (climbs(spec, name))
        throw deny(
          spec,
          `a file of ${name} is named by its path inside the package, with no "." or ".." folders, node_modules, backslashes, "%" or "~", and no folder whose name ends in a dot or a space`,
        );
      // (one of the kit's packages: only by the names the list gives it, before Node looks for anything)
      const names = namesOf(name);
      if (names && !names.includes(spec)) throw deny(spec, `${onlyNames(name)}${leftOut(spec)}`);
    }
  }
  return fromDesign;
}
