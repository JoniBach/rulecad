// Where things are. The tool (TOOL: this package: lib/, templates/) and the workspace (WS: your projects, your rules,
// and what's generated) are separate folders.
//   The command's workspace is $CAD_WORKSPACE, else the nearest folder at or above the current one with a
//   cad.config.json, else the current folder. A program opens workspaces of its own (openWorkspace, issue #500), as many
//   as it likes in one process, and runs calls in one (withWorkspace, or a function's `workspace` option): every reader
//   below reads the workspace a call works in (workspace()), never one fixed as this module loaded.
//   cad.config.json: { "printer": "x1c", "engine": "manifold", "viewUrl": "https://…/", "targets": { "show": "targets/show.mjs", "shorten": "gist" } }
//     printer   the rule set a print is checked against (bed, overhang, bridges); a project.json's "printer" wins
//     engine    the boolean engine of designs whose object names none: "manifold" (with manifold-3d installed; a new
//               workspace's) or "jscad", the default (design.mjs booleans)
//     viewUrl   the model page that links open (the public one by default: it reads links as data, nothing is uploaded)
//     targets   optional extras: show (put a model on display: a module of your own) and shorten (short links: "gist")
//     designTimeout, designMemory   how long a design may run in the sandbox (seconds) and the memory it may hold
//               (megabytes): sandbox.mjs designLimits; above the defaults, only once the workspace is trusted
import fs from '#fs';
import { env } from './env.mjs';
import path from '#path';
import {
  host,
  defaultHost,
  over,
  processHost,
  inScope,
  scoped,
  readJson,
  guardReads,
  readOwnText,
  kitFile,
  writesInMemory,
} from './host.mjs';
import { plainName } from './names.mjs';
import { designPlace } from './design-place.mjs';
import { CadError } from './errors.mjs';

/**
 * The cad package's own folder, where the host in use as this module loads finds it (host.mjs kitFile: Node's, where
 * Node finds it; a page's, /node_modules/@rulecad/cad).
 */
export const TOOL = path.dirname(kitFile('@rulecad/cad/package.json'));

// The workspace's folder for the command: $CAD_WORKSPACE, else the nearest folder up from here with a cad.config.json,
// else the folder you are in
function find() {
  if (env.CAD_WORKSPACE) return path.resolve(env.CAD_WORKSPACE);
  const here = globalThis.process?.cwd() ?? '/'; // (a page has no folder it is in: the top of its memory)
  for (let dir = here; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'cad.config.json'))) return dir;
    if (dir === path.dirname(dir)) return here; // none: where you are
  }
}

/**
 * The command's workspace folder: CAD_WORKSPACE where it is set, else the nearest folder up from here with a
 * cad.config.json, else the folder you are in. Found once, as this module loads (a few looks at the disc, nothing
 * read), for code that imported it before workspaces were objects: the library itself reads the workspace a call runs
 * in (workspace(), below), so two workspaces can be open in one process.
 */
export const WS = find();

// The kit's own rule sets (@rulecad/rules), found the first time a workspace's rule folders are asked for
let kitRules = null;
const kitRuleDir = () => (kitRules ??= path.dirname(kitFile('@rulecad/rules/x1c.json'))); // (through the host: a page's holds them in memory)

/** The kit's own model page, which links open unless a workspace names another (viewUrl in cad.config.json). */
export const DEFAULT_VIEW = 'https://jonibach.github.io/rulecad/';

/**
 * @typedef {object} Workspace
 * @property {string} root the workspace's folder
 * @property {import('./host.mjs').Host} host how its files are read and written: Node's file system, or a workspace in
 *   memory
 * @property {Record<string, any>} config its cad.config.json, over the defaults (read when first asked for)
 * @property {Error | null} configError a cad.config.json that doesn't read, kept for a command to report in its own words
 * @property {string[]} ruleDirs where its rule sets are looked for: its own rules/, then the kit's
 * @property {{ projects: string, project: (p: string) => string, cache: (...p: string[]) => string,
 *   preview: (...p: string[]) => string, exports: (...p: string[]) => string, versions: (...p: string[]) => string }} paths
 * @property {(project?: string, dir?: string) => string} printerOf the printer a project's prints are checked against
 * @property {string[]} notes what the library had to say while working in it (a rule set copied in, an optimisation
 *   begun), as data: a command prints them, a program shows them or not
 * @property {(text: string) => void} note add to notes (the command's own workspace prints it as well)
 * @property {boolean} live whether long work shows how far it has got on the terminal: the command's own workspace,
 *   on a terminal, alone
 * @property {<T>(fn: () => T) => T} run run `fn` in this workspace (withWorkspace)
 */

/**
 * A workspace: its folder, the host its files are read and written through, its settings, rule folders and paths. Each
 * is its own: open two and a call in one (withWorkspace, or a function's `workspace` option) reads only that one's
 * settings, rule sets and files, and writes its outputs to that one's .cache/, exports/ and .preview/. Nothing is read
 * until it is asked for: cad.config.json on the first look at `config`.
 * @param {string} [root] the workspace's folder (a memory host's root where none is given)
 * @param {Partial<import('./host.mjs').Host>} [withHost] the host its files are read through: the default host (Node's
 *   file system in Node) unless given, and what a host given in part leaves out (host.mjs over); a memoryHost's root
 *   must be the workspace's
 * @param {{ onNote?: (text: string) => void }} [options] onNote: told of each note as it is made
 * @returns {Workspace}
 */
export function openWorkspace(root, withHost = defaultHost, { onNote } = {}) {
  const given = /** @type {any} */ (withHost);
  if (root == null && given.root == null)
    throw new CadError('workspace.root', "name the workspace's folder: openWorkspace(root, host)");
  const top = path.resolve(root ?? given.root);
  if (given.root != null && path.resolve(given.root) !== top)
    throw new CadError(
      'workspace.root',
      `this host holds the workspace at ${path.resolve(given.root)}, not ${top}: open the workspace at its host's root, or make the host with { root: ${JSON.stringify(top)} }`,
    );
  const h = over(given);
  return makeWorkspace(top, () => h, onNote);
}

function makeWorkspace(root, hostOf, onNote, live = false) {
  let own = null,
    real = null;
  const w = /** @type {any} */ ({
    root,
    get host() {
      return hostOf();
    },
    notes: [],
    live,
    note(text) {
      w.notes.push(text);
      onNote?.(text);
    },
    run: (fn) => inScope(w, fn),
    // (per workspace: the folders looked through for links this run, and its real path, found once)
    walked: new Set(),
    real() {
      if (real == null)
        try {
          real = fs.realpathSync(root);
        } catch {
          real = path.resolve(root);
        }
      return real;
    },
    // what other modules keep for a workspace while it is open (its overlaps read, say), by name
    kept: new Map(),
    get config() {
      return settings().config;
    },
    get configError() {
      return settings().error;
    },
    get ruleDirs() {
      return [...new Set([path.join(root, 'rules'), kitRuleDir()])];
    },
    paths: {
      projects: path.join(root, 'projects'),
      project: (p) => path.join(root, 'projects', plainName(p, 'project name')), // (a name from a file or the command line: never ../)
      cache: (...p) => path.join(root, '.cache', ...p),
      preview: (...p) => path.join(root, '.preview', ...p),
      exports: (...p) => path.join(root, 'exports', ...p),
      versions: (...p) => path.join(root, '.versions', ...p),
    },
    printerOf: (project, dir) => inScope(w, () => printerIn(w, project, dir)),
  });
  // cad.config.json, read the first time it is asked for, through the workspace's own host and guards. One that doesn't
  // parse is kept as configError for the command to report in its own words: an error here would reach a person as a
  // stack trace
  const settings = () => {
    if (own) return own;
    const f = path.join(root, 'cad.config.json');
    let mine = {},
      error = null;
    inScope(w, () => {
      try {
        if (w.host.exists(f)) mine = readJson(f);
      } catch (e) {
        error = e;
      }
    });
    own = { config: { printer: 'x1c', viewUrl: DEFAULT_VIEW, targets: {}, ...mine }, error };
    return own;
  };
  return w;
}

// The command's own workspace (WS on Node's file system, through the host useHost set), opened when first used; a
// host with a root of its own (memoryHost) is its own workspace, one for each such host, so a workspace in memory is
// the workspace without CAD_WORKSPACE naming its root. The command's workspace prints its notes (on stderr, as the
// command's own words); one in memory, or opened by a program, keeps them as data
let command = null;
const ofHost = new WeakMap();
/**
 * The workspace a call works in: the one it runs in (withWorkspace, or a function's `workspace` option), else the
 * workspace of the host useHost set where that has a root (a workspace in memory), else the command's (WS).
 * @returns {Workspace}
 */
export function workspace() {
  const s = scoped();
  if (s) return s;
  const h = /** @type {any} */ (processHost());
  if (h.root != null) {
    let w = ofHost.get(h);
    if (!w) ofHost.set(h, (w = makeWorkspace(path.resolve(h.root), () => h)));
    return w;
  }
  return (command ??= makeWorkspace(
    WS,
    processHost,
    (text) => globalThis.process?.stderr.write(`${text}\n`), // (a page's notes are kept as data alone)
    !!globalThis.process?.stderr.isTTY,
  ));
}
/** The folder of the workspace a call works in (workspace().root). @returns {string} */
export const wsRoot = () => workspace().root;
/**
 * Run `fn` in workspace `w`: everything it calls, through every await, reads that workspace's settings, rule sets and
 * files through its host, and writes its outputs there. With no workspace, `fn` runs in the one in use.
 * @template T @param {Workspace | null | undefined} w @param {() => T} fn @returns {T}
 */
export const withWorkspace = (w, fn) => (w ? inScope(w, fn) : fn());

// Links out of the workspace. A workspace can come from anyone, and git carries symbolic links: a rules/x.json, a
// design's .json or a folder of a project that is a link to a file of the user's elsewhere (a key in their home folder)
// would be read as the workspace's own, and what is read can end up in a model link or an exported file. So the
// workspace's own files are read only where they really are inside it: by the file's real path (every link on its way
// followed) against the workspace's real path. node_modules is left alone: packages are linked in from elsewhere as a
// matter of course (npm link, a workspace of packages), and the sandbox holds what a design may load of them.
const wsReal = () => workspace().real();
const within = (dir, f) => {
  const rel = path.relative(dir, f);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};
/**
 * The error for a link in the workspace that leads out of it: code workspace.outside, naming the link.
 * @param {string} link the link, inside the workspace @param {string} to where it really leads
 */
export function outsideError(link, to) {
  const root = wsRoot(),
    name = path.relative(root, link) || link;
  return Object.assign(
    new Error(
      `${name} is a link to ${to}, outside this workspace (${root}), so it isn't read: a workspace may read only its own files, and a link could hand a file of yours elsewhere to a design or a model link. To share a file between workspaces, copy it into the workspace, or put it in a package and install that`,
    ),
    { code: 'workspace.outside', file: link },
  );
}
/**
 * The refusal for a folder a design may read that can't be listed (it may be passed through, mode 0111, but what is in
 * it can't be read): a link in it can't be looked at, so it is refused as a link out would be (issue #762).
 * @param {string} dir the folder
 * @returns {Error} code workspace.outside, naming the folder
 */
export function unlistedError(dir) {
  const root = wsRoot(),
    rel = path.relative(within(root, dir) ? root : wsReal(), dir),
    name = !rel || rel.startsWith('..') || path.isAbsolute(rel) ? dir : rel;
  return Object.assign(
    new Error(
      `${name} is a folder whose files can't be listed (it may be passed through, but what is in it can't be read), so the design isn't run: in the sandbox a design reads only its own project, and a link in a folder that can't be looked through could hand it a file of another project or of yours elsewhere. Let the folder be listed (chmod u+r on it), or take it out of the project`,
    ),
    { code: 'workspace.outside', file: dir },
  );
}
// A path into one of these folders spelt another way, spelt as the folder is: in other capitals
// (/Users/me/Designs/rules/x.json for /Users/me/designs) or with its accents written as a letter and a mark (é as e and
// a combining accent), which the discs of macOS and Windows take for the same name, or through a link elsewhere to the
// workspace's folder (~/link-to-designs/rules/x.json). Each names a file of the workspace, and its links are looked at
// as any other's. Before, such a path was taken for one outside the workspace and read without a look, so a link in
// rules/ to a file of yours elsewhere was read through it (issue #500). Found by the disc itself: the first folder on
// the path that is the workspace's folder (the same device and file number), never by comparing names.
// The numbers are read in full (bigint): Windows numbers a file with 64 bits, more than a plain number holds, so two
// folders whose numbers differ only in their last digits read as one number, and a folder elsewhere was taken for the
// workspace's. `sure`: for a caller that lets a file in on the match (designProject), the folder must also be the
// workspace's by the full name the system itself gives it (realpathSync.native: every link followed, a short name
// written out), since a disc may number two folders alike (a copy of a whole disc keeps its numbers, and a network
// share may number none of its files apart). The callers that only look harder at a match (ownFile, noLinksOut) go by
// the numbers alone: for them a folder wrongly taken for the workspace's is a file looked at that need not have been.
function ownSpelling(abs, roots, { sure = false } = {}) {
  for (const r of roots) if (within(r, abs)) return abs;
  const numbers = (f) => fs.statSync(f, { bigint: true });
  let x;
  try {
    x = numbers(roots[0]);
  } catch {
    return abs; // (no workspace folder there: nothing of it to name)
  }
  if (!x.ino) return abs; // (a disc that numbers no files, as some give 0 for each: one number would match every folder)
  const fullName = (f) => {
    try {
      return fs.realpathSync.native(f);
    } catch {
      return null; // (a disc that can't say: not known to be the same folder)
    }
  };
  const disc = path.parse(abs).root, // (/, or C:\ on Windows: never C: alone, which is a folder of its own there)
    parts = abs.slice(disc.length).split(path.sep).filter(Boolean);
  for (let i = 0; i <= parts.length; i++) {
    try {
      const at = path.join(disc, ...parts.slice(0, i)),
        y = numbers(at);
      if (y.ino !== x.ino || y.dev !== x.dev) continue;
      if (sure && (fullName(at) === null || fullName(at) !== fullName(roots[0]))) continue; // (alike by number only)
      return path.join(roots[0], ...parts.slice(i));
    } catch {
      return abs; // (a folder on the way not there: nor is anything below it)
    }
  }
  return abs;
}
/**
 * `file`, when it is not the workspace's (one of the kit's rule sets, a package), or when it really is inside the
 * workspace; else an error (code workspace.outside) naming the link on its way that leads out. A file not there yet is
 * returned as it is: reading it finds nothing, and says so.
 * @param {string} file
 * @returns {string}
 */
export function ownFile(file) {
  // (a workspace in memory has no links: memoryHost's own writers, whatever the host is named. Any other host is held
  // to the guard, a host given in part too, which over() names 'custom' however it reads: an editor's that reads the
  // disc through functions of its own would otherwise read a link out of the workspace as the workspace's own. On a
  // host with no disc behind it, the look finds nothing and the file is read as it is)
  if (writesInMemory()) return file;
  const root = wsRoot(),
    abs = ownSpelling(path.resolve(file), [root, wsReal()]),
    base = within(root, abs) ? root : within(wsReal(), abs) ? wsReal() : null;
  if (!base) return file; // (not the workspace's)
  // (the workspace's own node_modules only: a project, or any other folder, named node_modules is the workspace's)
  if (path.relative(base, abs).split(path.sep)[0] === 'node_modules') return file;
  let real;
  try {
    real = fs.realpathSync(abs);
  } catch {
    return file;
  }
  if (within(wsReal(), real)) return file;
  // the link that leads out: the first on the way down from the workspace whose real path is outside it
  const parts = path.relative(base, abs).split(path.sep);
  for (let i = 1; i <= parts.length; i++) {
    const p = path.join(base, ...parts.slice(0, i));
    try {
      if (fs.lstatSync(p).isSymbolicLink() && !within(wsReal(), fs.realpathSync(p)))
        throw outsideError(path.join(root, ...parts.slice(0, i)), fs.realpathSync(p));
    } catch (e) {
      if (e.code === 'workspace.outside') throw e;
    }
  }
  throw outsideError(path.join(root, ...parts), real);
}
// The folders already looked through this run (by real path), each workspace's own (Workspace walked): a run builds
// many designs of one project, and its links don't change under it, so each folder is walked once
/**
 * Throws (code workspace.outside, naming the link) if any of these folders of the workspace, or a folder in them,
 * holds a link whose real path is outside the workspace. The sandbox may read the whole workspace, and Node's
 * permission model follows a link even to a place it was not allowed to read: so before a design runs there, the
 * folders it may read (its project, the rule sets) are looked through. A link that stays inside the workspace is
 * followed and its folder looked through too; node_modules is left to the sandbox's import hook (sandbox-hooks.mjs),
 * and a folder outside the workspace (a design named by a path elsewhere) is not the workspace's to look through.
 * @param {string[]} dirs
 */
export function noLinksOut(dirs) {
  if (writesInMemory()) return; // (as ownFile: only memoryHost's own workspace has no disc to hold a link)
  const root = wsRoot(),
    walked = workspace().walked;
  const look = (dir, shown) => {
    let real;
    try {
      real = fs.realpathSync(dir);
    } catch {
      return; // (no such folder)
    }
    if (walked.has(real) || !within(wsReal(), real)) return;
    walked.add(real);
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return; // (gone since)
      throw unlistedError(shown); // (a link in it would go unseen: fail closed)
    }
    for (const e of entries) {
      if (e.name === 'node_modules') continue;
      const p = path.join(dir, e.name),
        named = path.join(shown, e.name);
      if (e.isSymbolicLink()) {
        let to;
        try {
          to = fs.realpathSync(p);
        } catch {
          continue; // (a link to nothing: reading it finds nothing)
        }
        if (!within(wsReal(), to)) throw outsideError(named, to);
        if (fs.statSync(p).isDirectory()) look(p, named);
      } else if (e.isDirectory()) look(p, named);
    }
  };
  try {
    for (const d of dirs) {
      if (!d) continue;
      const abs = ownSpelling(path.resolve(d), [root, wsReal()]); // (in other capitals, accents or through a link: the same)
      if (!within(root, abs) && !within(wsReal(), abs)) continue;
      ownFile(abs); // (the folder itself, or one on its way, a link out: projects/p or rules/ linked in from elsewhere)
      look(abs, abs);
    }
  } catch (e) {
    walked.clear(); // (looked through afresh next time: the link may be put right by then)
    throw e;
  }
}

// One of the workspace's text files, read only where it really is inside it (ownFile): host.mjs's, held to ownFile below
export { readOwnText };
// Every JSON file the tool reads (readJson) is held to this: the workspace's rule sets, projects, designs, assemblies
guardReads(ownFile);

// What the command's code imported as constants before workspaces were objects: each now reads the workspace a call
// works in (workspace()), so code that imports them works in whichever workspace it is called in
// (nothing is read as the module loads: `list` says whether it stands for a list, without asking the workspace)
const live = (of, list = false) =>
  new Proxy(/** @type {any} */ (list ? [] : {}), {
    get: (_, k) => {
      const now = of(),
        v = now[k];
      return typeof v === 'function' && list ? v.bind(now) : v;
    },
    has: (_, k) => k in of(),
    ownKeys: () => Reflect.ownKeys(of()),
    // (a list's length as the list has it, never to be configured, as the empty list standing in for it has its own)
    getOwnPropertyDescriptor: (_, k) => {
      const d = Reflect.getOwnPropertyDescriptor(of(), k);
      return d && (list && k === 'length' ? { ...d, configurable: false } : { ...d, configurable: true });
    },
  });
/**
 * cad.config.json of the workspace a call works in, over the defaults (workspace().config): { printer, viewUrl,
 * targets, … }.
 * @type {Record<string, any>}
 */
export const config = live(() => workspace().config);

/**
 * Rule sets: the workspace's own first (your copies, with your measurements), then the published ones
 * (@rulecad/rules). The rule folders of the workspace a call works in (workspace().ruleDirs).
 * @type {string[]}
 */
export const RULE_DIRS = live(() => workspace().ruleDirs, true);

/** The folders of the workspace a call works in (workspace().paths). */
export const paths = {
  get projects() {
    return workspace().paths.projects;
  },
  project: (p) => workspace().paths.project(p),
  cache: (...p) => workspace().paths.cache(...p),
  preview: (...p) => workspace().paths.preview(...p),
  exports: (...p) => workspace().paths.exports(...p),
  versions: (...p) => workspace().paths.versions(...p),
};
/**
 * The folder the autorouter's results are kept in: RULECAD_ROUTE_CACHE where it is set (a folder the user shares
 * between workspaces), else the .cache/routes of the workspace a call works in; null with CAD_NO_CACHE and no
 * RULECAD_ROUTE_CACHE.
 * @returns {string | null}
 */
export const routeCache = () => env.RULECAD_ROUTE_CACHE || (env.CAD_NO_CACHE ? null : paths.cache('routes'));

// Whether a folder is one a design's project may be directly in: the workspace's projects folder, by the workspace's
// path or its real one (macOS spells its temporary folders through /var and /private/var), or, with releases, a
// release's copy of it (.versions/<project>/<name>@<version>/projects, lib/versions.mjs materialise). `also`:
// copies of a workspace elsewhere, whose projects folders count too (host.mjs's copy of a workspace held in memory).
// Never a projects folder inside a project, or one by another name: a projects folder is the workspace's own.
const projectsFolder = ({ also = [], releases = true } = {}) => {
  const roots = [...new Set([wsRoot(), wsReal()])],
    copies = also.map((r) => path.resolve(r)),
    folders = [...roots, ...copies].map((r) => path.join(r, 'projects'));
  return (folder) =>
    folders.includes(folder) ||
    (releases &&
      roots.some((r) => {
        const rel = path.relative(path.join(r, '.versions'), folder);
        const steps = rel.split(path.sep);
        return !path.isAbsolute(rel) && steps.length === 3 && steps[2] === 'projects' && !steps.includes('..');
      }));
};
/**
 * The project of a design file (issue #792): `{ project, name, dir }`, dir the project's folder, the one folder of the
 * workspace the sandbox lets the design read. A design file is `projects/<project>/objects/<name>.js`, its .json
 * beside it, in the workspace's projects folder (or a release's copy of it, under .versions/); anything else is
 * refused with code design.place, before it runs, saying where a design file belongs. (It used to be "the folder two
 * above the .js", which for a design file put directly in projects/<name>/ was the whole projects/ folder.) Read from
 * the path alone: a link on the way is the sandbox's to refuse (sandbox.mjs linkOnWay).
 * @param {string} file the design's .js (or .json), by the path it is named by
 * @param {{ also?: string[], releases?: boolean }} [options] also: copies of a workspace elsewhere whose projects
 *   folders count too; releases: false refuses a release's copy (a design named on the command line)
 * @returns {{ project: string, name: string, dir: string }}
 */
export function designProject(file, options) {
  const isProjects = projectsFolder(options),
    at = path.resolve(String(file));
  // (as it is named, or with the folder that would hold its projects folder read by its real path, as macOS spells a
  // temporary folder through /var or /private/var: only that folder, so a link below it is still the sandbox's)
  let place = designPlace(at, isProjects);
  if (!place) {
    const up = path.dirname(path.dirname(path.dirname(path.dirname(at))));
    try {
      place = designPlace(path.join(fs.realpathSync(up), path.relative(up, at)), isProjects);
    } catch {
      // (not on the disk, as in a workspace held in memory: read as it is named)
    }
  }
  // (or with the workspace's folder spelt another way, found by the disc itself: Windows has a short name for a folder,
  // C:\Users\RUNNER~1 for C:\Users\runneradmin, which realpathSync leaves as it was typed, so the workspace reached by
  // one name and the design named by the other were two places, and the design was refused as outside the workspace. Only
  // the workspace's folder is spelt anew, so a link below it is still the sandbox's. `sure`: a design is let in on this
  // match, so the folder must be the workspace's by its full name too, not by its numbers alone)
  const root = wsRoot(),
    own = writesInMemory() ? at : ownSpelling(at, [root, wsReal()], { sure: true });
  if (!place && own !== at) place = designPlace(own, isProjects);
  if (place) return place;
  const inside = within(root, own) || within(wsReal(), own),
    shown = inside
      ? path
          .relative(within(root, own) ? root : wsReal(), own)
          .split(path.sep)
          .join('/')
      : at;
  throw new CadError(
    'design.place',
    inside
      ? `${shown} is not in a project's objects folder, so the design isn't run: a design file belongs in its project's objects folder, as projects/<project>/objects/<name>.js with its .json beside it, and reads only the files of that project. Move the two files into the objects folder of a project in the workspace's projects folder, and name the design as <project>/<name>`
      : `${shown} is outside this workspace, so the design isn't run: a design file belongs in its project's objects folder in this workspace, as projects/<project>/objects/<name>.js with its .json beside it, and reads only the files of that project. Run cad in that design's own workspace, or copy the design into a project of this one`,
    { file: own },
  );
}

/**
 * The printer a project's prints are checked against: project.json's "printer", else cad.config.json's. Either is a
 * rule set's name, which becomes part of a path (rules/<printer>.json, and the kit's), so it must be a plain name.
 * dir: the project's folder as a release has it (lib/versions.mjs materialise), so it draws for the printer it named
 * then. "printer" itself is not a printer's name: it is the name a design gives whichever printer its project names
 * (below). Of the workspace a call works in (a workspace's own: its printerOf).
 * @param {string} [project] @param {string} [dir] @returns {string}
 */
export const printerOf = (project, dir) => printerIn(workspace(), project, dir);
function printerIn(w, project, dir = project && w.paths.project(project)) {
  const f = dir && path.join(dir, 'project.json');
  const own = f && host.exists(f) && readJson(f).printer;
  const [name, where] = own ? [own, path.relative(w.root, f)] : [w.config.printer, 'cad.config.json'];
  if (name === 'printer')
    throw new CadError(
      'project.printer',
      `${where}: "printer" names whichever printer a project prints on, so it can't be the printer's own name: name its rule set, as x1c or mk4`,
    );
  return plainName(name, '"printer" field', where);
}
// The rule set a name in a design's "uses" reads: its own, or for "printer" the project's printer (printer.line reads
// the line of whichever printer the project names; @rulecad/variables resolve's printer option). A workspace that
// has a rule set of its own called printer (rules/printer.json, made before "printer" named the project's printer)
// keeps reading it, as @rulecad/variables reads a set handed in as sets.printer: its designs draw what they drew.
// dir: the project's folder as a release has it, whose rules/ is two folders up (lib/versions.mjs materialise).
const PRINTER = 'printer';
/**
 * The rule set a name in a design's uses reads: the name itself, or for "printer" the project's printer (a
 * workspace's own rules/printer.json is still read as it was).
 */
export const ruleSetOf = (u, project, dir) => {
  if (u !== PRINTER) return u;
  if (host.exists(path.join(dir ? path.join(dir, '..', '..', 'rules') : RULE_DIRS[0], `${PRINTER}.json`)))
    return PRINTER;
  return printerOf(project, dir);
};
// "printer" as the name of a new rule set: refused, since the workspace's own rules/printer.json would then stand for
// the printer of every project (ruleSetOf, above).
/** Refuse "printer" as a new rule set's name. @param {string} name @param {string} [what] what it would name, for the message */
export function refusePrinterAsSetName(name, what = 'a rule set') {
  if (name === PRINTER)
    throw new CadError(
      'rules.name',
      `"printer" names whichever printer a project prints on, so it can't name ${what}: give it a name of its own, as mk3s (for a printer: cad rules draft printer mk3s)`,
    );
}

// Trust: a workspace that turns the design sandbox off ("sandbox": false) or runs code of its own as a target (any
// name but one of the kit's own, below) runs that code outside the sandbox. (Board designs run in the sandbox, as
// every design does: they ask nothing.) A workspace cloned from elsewhere
// could do that on its first command, so it is asked once: cad trust records this folder, with what it asked for, in
// the user's own list (~/.config/rulecad/trusted.json, or $CAD_TRUSTED); asking for more later is asked again.
import os from '#os';
const TRUSTED = () => env.CAD_TRUSTED || path.join(os.homedir(), '.config', 'rulecad', 'trusted.json');
/**
 * The kit's own targets, by exact name. A target is the kit's own only if its name is a key here, never because of
 * what its name looks like or because a file of that name happens to be in the kit: anything else in "targets" (a
 * bare name, a path with / or \, a ../ name that reaches one of the kit's modules) is the workspace's code, and asked
 * about.
 */
export const OWN_TARGETS = Object.freeze(
  Object.assign(Object.create(null), { gist: new URL('./targets/gist.mjs', import.meta.url).href }),
);
/** Whether a target name in cad.config.json is one of the kit's own (exactly a key of OWN_TARGETS). */
export const isOwnTarget = (name) => typeof name === 'string' && Object.hasOwn(OWN_TARGETS, name);
/** The time a design may run in the sandbox unless the workspace says otherwise, in seconds (sandbox.mjs designLimits). */
export const DESIGN_TIMEOUT = 3600;
/** The memory a design's JavaScript may hold in the sandbox unless the workspace says otherwise, in megabytes. */
export const DESIGN_MEMORY = 4096;
// A design's limits raised above these by cad.config.json are asked about too: a workspace cloned from elsewhere could
// otherwise take the limits away (a month, a million megabytes) and have a design fill the machine on its first command
const above = (v, limit) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n > limit ? n : null;
};
/** What this workspace asks to run outside the sandbox, or past the sandbox's limits: [] when nothing. */
export function asks(cfg = config) {
  const own = Object.entries(cfg.targets || {})
    .filter(([, v]) => v && !isOwnTarget(v))
    .map(([k, v]) => `the ${k} target ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  const time = above(cfg.designTimeout, DESIGN_TIMEOUT),
    memory = above(cfg.designMemory, DESIGN_MEMORY);
  return [
    ...(cfg.sandbox === false ? ['designs run outside the sandbox'] : []),
    ...(time != null ? [`designs run for up to ${time} s`] : []),
    ...(memory != null ? [`designs use up to ${memory} MB`] : []),
    ...own,
  ].sort();
}
const trustList = () => {
  try {
    return JSON.parse(fs.readFileSync(TRUSTED(), 'utf8'));
  } catch {
    return {};
  }
};
/** Whether the user has trusted this workspace for all it asks. */
export const trusted = (cfg = config) => {
  const a = asks(cfg);
  if (!a.length || env.CAD_TRUST === '1') return true;
  const t = trustList()[wsRoot()];
  return !!t && a.every((x) => t.includes(x));
};
/** Trust this workspace for what it asks now. */
export function trust(cfg = config) {
  const list = trustList(),
    root = wsRoot();
  list[root] = asks(cfg);
  fs.mkdirSync(path.dirname(TRUSTED()), { recursive: true });
  fs.writeFileSync(TRUSTED(), JSON.stringify(list, null, 2) + '\n');
  return list[root];
}
/**
 * Throws, saying what it asks, where it asks it and how to allow it, when this workspace isn't trusted for what it asks.
 * @param {object} [cfg]
 */
export function needTrust(cfg = config) {
  if (trusted(cfg)) return;
  throw Object.assign(
    new Error(
      `this workspace asks for ${asks(cfg).join(' and ')} (cad.config.json). If you trust it, run cad trust once; until then, it isn't done`,
    ),
    { code: 'workspace.untrusted' },
  );
}
