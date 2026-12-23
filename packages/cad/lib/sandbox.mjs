// Designs are code. A JSCAD design runs in a sandbox: another Node process with Node's permission model on, started
// with no --allow-fs-write, --allow-child-process, --allow-addons, --allow-wasi or --allow-net, reads allowed only in
// the folders readable() lists (of the workspace, only the design's own project), and none of this process's environment (no tokens). On top of Node's boundary, to keep
// a design to making shapes: the import hook (sandbox-hooks.mjs) lets it import only the packages in ALLOWED there and
// files of its own project, and loads no CommonJS file of the project (which would have the CommonJS loader to hand);
// the runner (sandbox-run.mjs, with sandbox-lock.mjs) takes away fetch and its kin and process's own ways to Node's
// modules, shuts the CommonJS loader to Node's modules, and gives the design plain streams in place of the standard
// streams' sockets. What that leaves a design, Node version by Node version, is the table in the Sandbox section
// of docs/running-designs.md (its rows tried by test/sandbox-docs.test.mjs, sandbox-loader.test.mjs and sandbox.test.mjs): it can never
// write files or start programs, reads only what its imports name (its project's files, the allowed packages), and
// reaches no socket by any way the tests know of. Before Node 25 that last rests on the runner alone, in the design's
// own process, as the permission model doesn't cover the network: cad says so once a run (networkWarning). From Node
// 25 the permission model shuts the network too.
// So: run only designs you trust, as with any code.
// It gets its values as data and sends back its parts' faces. A workspace that trusts its designs sets
// "sandbox": false in cad.config.json (counted once the user has run cad trust there) or CAD_TRUST=1.
// Board designs (engine pcb) run here too, with the board engine: the sandbox may then also read @rulecad/pcb and what
// it loads (tscircuit's packages), the design gets v.pcb as it would in the tool's process (v.pcb.mountHole reads the
// workspace's thread sets, handed in as data), the runner builds the board's Circuit JSON, and the reply carries it
// (with the keyboard matrix and a cloned board's source) for the tool to check and make the board's solid and files
// from. The autorouter's results come back the same way as a lamina's stages, for the tool to keep.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { constants as bufferConstants } from 'node:buffer';
import * as nodeModule from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import {
  wsRoot,
  TOOL,
  config,
  trusted,
  DESIGN_TIMEOUT,
  DESIGN_MEMORY,
  ownFile,
  unlistedError,
  designProject,
  routeCache,
  workspace,
} from './workspace.mjs';
import { fromFaces } from './parts.mjs';
import { located } from './errors.mjs';
import { STAGES_MOST, ROUTES_MOST } from './kept.mjs';
import { keptHeads, cacheKeyFile, isWithin } from './cache-file.mjs';
import { ALLOWED, NOTES_FD } from './sandbox-hooks.mjs';
import { whereIs } from './programs.mjs';

const flag = (() => {
  const f = process.allowedNodeEnvironmentFlags;
  return f.has('--permission')
    ? '--permission'
    : f.has('--experimental-permission')
      ? '--experimental-permission'
      : null;
})();

const inThread = typeof nodeModule.registerHooks === 'function'; // import hooks in this thread; older Node needs a worker for them

/** Whether designs run sandboxed here. */
// (a workspace's "sandbox": false counts only once the user has trusted it: cad trust)
export const sandboxed = () => !!flag && process.env.CAD_TRUST !== '1' && !(config.sandbox === false && trusted());

// What the sandbox may read: of the workspace, what `own` names (the design's project, the workspace's package.json and
// the design's own cache folders: runSandboxed), and the packages designs and the runner load (wherever npm put them), and
// what those load in turn (@rulecad/frames sizes a beam's operations through @rulecad/fixings). Node's permission
// model follows a link inside these folders wherever it leads, so a link in the design's project or rules/ that leads
// out of the workspace is refused before the sandbox starts (workspace.mjs noLinksOut, from design.mjs).
function readable({ board = false, extra = [], own = [wsRoot()] } = {}) {
  const real = (p) => {
    try {
      return fs.realpathSync(p);
    } catch {
      return null;
    }
  };
  const pkgDir = (name, from) => {
    // the package's folder: from its entry up to its package.json (exports may hide that file)
    try {
      let d = path.dirname(nodeModule.createRequire(from).resolve(name));
      while (!fs.existsSync(path.join(d, 'package.json')) && path.dirname(d) !== d) d = path.dirname(d);
      return d;
    } catch {
      return null;
    }
  };
  const fromWs = path.join(wsRoot(), 'package.json'),
    fromTool = path.join(TOOL, 'package.json');
  // Every node_modules above the workspace and the tool (package lookups read their links), and where links lead
  const up = (dir) => {
    const out = [];
    for (let d = dir; ; d = path.dirname(d)) {
      out.push(path.join(d, 'node_modules'));
      if (path.dirname(d) === d) return out;
    }
  };
  const dirs = [
    ...own,
    TOOL,
    ...[...up(wsRoot()), ...up(TOOL)].filter((d) => fs.existsSync(d)),
    ...[
      ...ALLOWED, // (what a design may import, and what the runner loads besides)
      '@rulecad/rules/x1c.json',
      '@rulecad/fea',
      '@rulecad/variables',
      'manifold-3d',
    ].flatMap((n) => [pkgDir(n, fromWs), pkgDir(n, fromTool)]),
    ...extra,
  ];
  const out = [
    ...new Set(
      dirs
        .filter(Boolean)
        .flatMap((d) => [d, real(d), path.join(real(path.dirname(d)) || path.dirname(d), path.basename(d))]) // (and by its folder's real path: a link spelled from there)
        .filter(Boolean),
    ),
  ];
  // A board's engine loads tscircuit's packages and @rulecad's own (smooth, rules, fixings): what it depends on, and
  // what they do in turn, wherever each really is. Most are in a node_modules listed above; a package linked in from
  // elsewhere (a workspace of packages, as rulecad's own repository is) is added by its real folder.
  if (board) out.push(...(engineDirs ||= engineFolders(out, real, pkgDir, fromTool))); // (found once a run: the packages don't move under it)
  return out;
}
let engineDirs = null;
// A package's name as npm allows it: never a path ("/home/me/.ssh/key", "../..") that would lead the walk below anywhere
const PACKAGE_NAME = /^(@[a-z0-9][\w.~-]*\/)?[a-z0-9][\w.~-]*$/i;
// The real folders of @rulecad/pcb and every package it loads, but those inside a folder the sandbox already reads.
// The engine the runner loads is the tool's own (sandbox-run.mjs imports it from here), so the walk starts there, never
// at a copy in the workspace: a workspace's node_modules is the workspace's to write, and a package.json there naming
// "dependencies" that lead out of it (a link, a path) would have the sandbox read wherever they lead. Each dependency is
// a package name, and its folder one whose package.json has that name.
function engineFolders(out, real, pkgDir, from) {
  const found = [],
    seen = new Set(),
    under = (d) => out.some((o) => d === o || d.startsWith(o + path.sep));
  const named = (d, n) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')).name === n;
    } catch {
      return false;
    }
  };
  // (the folder found, or the one above it of that name: by its entry, a package's dist/package.json may be found first,
  // but never above the node_modules it is in)
  const own = (d, n) => {
    for (; d && path.basename(d) !== 'node_modules' && path.dirname(d) !== d; d = path.dirname(d))
      if (named(d, n)) return d;
    return null;
  };
  const add = (d, n) => {
    d = d && own(d, n);
    if (!d || seen.has(d)) return;
    seen.add(d);
    if (!under(d)) found.push(d);
    walk(d);
  };
  const find = (n, dir) => {
    // (findPackageJSON where Node has it: exports that hide a package's entry from require don't hide this)
    const at = path.join(dir, 'package.json');
    try {
      if (nodeModule.findPackageJSON) {
        const f = nodeModule.findPackageJSON(n, pathToFileURL(at));
        if (f) return real(path.dirname(f));
      }
    } catch {
      /* by its entry, below */
    }
    return real(pkgDir(n, at) || '');
  };
  function walk(dir) {
    let j;
    try {
      j = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    } catch {
      return;
    }
    for (const n of Object.keys({ ...j.dependencies, ...j.optionalDependencies, ...j.peerDependencies }))
      if (PACKAGE_NAME.test(n)) add(find(n, dir), n);
  }
  add(real(pkgDir('@rulecad/pcb', from) || ''), '@rulecad/pcb');
  return found;
}

// A read the permission model refused, said with what to do. Node names the first path it may not read; when that is
// a link (macOS spells its temporary folders through /tmp and /var, both links into /private), the design's packages
// are reached through a node_modules link spelled through it, which the sandbox follows by its real path and may not.
function refused(e) {
  if (e.code !== 'design.sandbox' || !e.resource) return e.message;
  const res = e.resource,
    to = (() => {
      try {
        return fs.lstatSync(res).isSymbolicLink() ? fs.realpathSync(res) : null;
      } catch {
        return null;
      }
    })();
  const trust = 'or trust the workspace ("sandbox": false in cad.config.json, then cad trust)';
  return to
    ? `the design's sandbox was refused ${res}, a link to ${to}: something the design loads is reached through it (a node_modules link spelled through ${res}, most likely). Make that link with its real path (ln -s "$(pwd -P)/node_modules"), ${trust}`
    : `the design's sandbox was refused ${res}: a design may read only its workspace and the packages it uses. Keep what it needs inside the workspace, ${trust}`;
}

// The child's reply is untrusted input. The design shares the runner's process, so it can print anything on the
// stdout the reply is read from, and end the process before the runner prints the real one. So every field is checked
// before it is used (checkReply), and the only thing written from it is a stage of the cache: under a key of the form
// the stage cache makes (@rulecad/flexures cache.mjs: `${name}-${sha256 hex}`, a name such as "physics" or "flood
// probe"), as a file directly in the design's own stages folder (stageFile), which only that design reads: a key is a
// hash anyone can work out, so a stage handed back under another design's key must never be read by that design. Nor
// by a later version of this one: the text under a key can be anything the design chose, so the tool holds what is
// handed back until it has checked the run against the design's code, and keeps it for that code alone (design.mjs
// designFolder and heldPuts, issue #746). A
// reply that is not one the runner makes, or that hands back more stages than a build makes (STAGES_MOST), is refused
// whole, with nothing written.

// A cache folder the sandbox reads (the stages, the routes): one of the workspace's only where it really is inside it.
// A cloned workspace's .cache/ that is a link to a folder elsewhere is not read from (null: every stage a miss), and the
// runner reads a file of the folder only where it really is in it (sandbox-run.mjs fromFolder).
const ownFolder = (dir) => {
  try {
    return ownFile(dir);
  } catch (e) {
    if (e.code === 'workspace.outside') return null;
    throw e;
  }
};

const isLink = (f) => {
  try {
    return fs.lstatSync(f).isSymbolicLink();
  } catch {
    return false;
  }
};
// Whether a folder, or one inside it, holds a link
const holdsLink = (dir) => {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .some((e) => e.isSymbolicLink() || (e.isDirectory() && holdsLink(path.join(dir, e.name))));
  } catch {
    return false;
  }
};
// The first link in a folder (its node_modules included) that leads anywhere but inside the folder itself or a folder
// the sandbox reads anyway (reads): { link, to }, or null. Each folder is looked through once, by its real path. A
// file with more than one name (a hard link: the same file as one elsewhere, another project's or yours) is such a
// link too ({ link, names }), and so is a folder that can't be listed ({ link, unlisted: true }), whose links can't be
// seen: refused rather than taken as holding none (issue #762).
function linkOut(dir, reads) {
  const inside = (f, d) => {
    const rel = path.relative(d, f);
    return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
  };
  const top = fs.realpathSync(dir),
    allowed = [top, ...reads.filter((r) => r !== dir)],
    seen = new Set();
  const look = (d) => {
    let real;
    try {
      real = fs.realpathSync(d);
    } catch {
      return null;
    }
    if (seen.has(real)) return null;
    seen.add(real);
    let entries;
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; // (gone since)
      return { link: d, unlisted: true }; // (a link in it would go unseen: fail closed)
    }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isFile()) {
        // a file with a second name (a hard link) may be another project's, or yours elsewhere, under a name of this one
        let names = 1;
        try {
          names = fs.lstatSync(p).nlink;
        } catch {
          continue; // (gone since)
        }
        if (names > 1) return { link: p, names };
      } else if (e.isSymbolicLink()) {
        let to;
        try {
          to = fs.realpathSync(p);
        } catch {
          continue; // (a link to nothing: reading it finds nothing)
        }
        if (!allowed.some((a) => inside(to, a))) return { link: p, to };
        if (inside(to, top) && fs.statSync(p).isDirectory()) {
          const found = look(p);
          if (found) return found;
        }
      } else if (e.isDirectory()) {
        const found = look(p);
        if (found) return found;
      }
    }
    return null;
  };
  return look(dir);
}

// The link that would hand a design a project other than its own, or null (issue #762). The project is the folder the
// design is named in (<project>/objects/<name>.js), read where it really is: so neither that folder nor one on its way
// down from the workspace may be a link (a project folder that is a link to another project would have the sandbox
// read that one; above it, a link would move every project), and the design's file must really be in the project (a
// design file, or its objects folder, that is a link to another project's design, to a file in projects/ or at the top
// of the workspace, is not). { link, to, project: true } where the link is the project folder or above it; { link, to }
// where it is the design's file or a folder between the two. Node's lstat reports a Windows junction as a link.
// (A design named by a path outside the workspace has only its project folder looked at.)
function linkOnWay(named, file, js, projectDir) {
  const realOf = (p) => {
    try {
      return fs.realpathSync(p);
    } catch {
      return p;
    }
  };
  const steps = (from, to) => {
    const rel = path.relative(from, to);
    if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;
    return rel.split(path.sep).map((_, i, all) => path.join(from, ...all.slice(0, i + 1)));
  };
  for (const p of steps(wsRoot(), named) || steps(realOf(wsRoot()), named) || [named])
    if (isLink(p)) return { link: p, to: realOf(p), project: true };
  if (isWithin(js, projectDir) && path.resolve(js) !== projectDir) return null;
  for (const p of steps(named, path.resolve(file)) || []) {
    if (!isLink(p)) continue;
    const to = realOf(p);
    if (!isWithin(to, projectDir) || to === projectDir) return { link: p, to };
  }
  return { link: path.resolve(file), to: js };
}
// The refusal for linkOnWay's link: code workspace.outside, naming the link, with what to do
function linkedError({ link, to, project }, named) {
  const rel = (p) => path.relative(wsRoot(), p).split(path.sep).join('/') || p;
  return Object.assign(
    new Error(
      project
        ? `${rel(link)} is a link to ${to}, so the design isn't run: in the sandbox a design reads only its own project's folder, and through the link it would read the files of another folder (another project's, or yours elsewhere). Copy the project's folder into the workspace in the link's place, or take the link out`
        : `${rel(link)} is a link to ${to}, which is not in this design's project (${rel(named)}), so the design isn't run: in the sandbox a design reads only its own project, and through the link it would read the files of another project, or yours elsewhere. Copy the design, and the files it imports, into the project in the link's place, or take the link out`,
    ),
    { code: 'workspace.outside', file: link },
  );
}
/**
 * The refusal runSandboxed gives a design reached through a link out of its own project (issue #762), or null: for a
 * kept build, looked at before it is used, so that such a design is stopped whether or not it has a build kept from
 * before (one made by an earlier cad, or while the link was not there). Null where a path can't be followed (the run
 * says why). A design file that is not where one belongs is given designProject's refusal (issue #792).
 * @param {string} file the design's .js, by the path it is named by
 * @returns {Error | null}
 */
export function linkedDesign(file) {
  let named;
  try {
    named = designProject(file).dir; // (where the design file belongs: anywhere else is this refusal, issue #792)
  } catch (e) {
    return e;
  }
  try {
    const linked = linkOnWay(named, file, fs.realpathSync(file), fs.realpathSync(named));
    return linked ? linkedError(linked, named) : null;
  } catch {
    return null;
  }
}

// The refusal for linkOut's link: code workspace.outside, naming the link, with what to do
const linkOutError = ({ link, to, names, unlisted }) =>
  unlisted
    ? unlistedError(link)
    : Object.assign(
        new Error(
          names
            ? `${link} has ${names} names, so the design isn't run: it is a hard link, the same file as one elsewhere (another project's, or yours), and in the sandbox a design reads only its own project; through the second name it would read that file, and every later change to it. Copy the file into the project in its place, or take it out`
            : `${link} is a link to ${to}, which a design of this project may not read, so the design isn't run: in the sandbox a design reads only its own project and the kit's packages, and a link would hand it a file of another project or of yours elsewhere. Copy the file into the project, or take the link out`,
        ),
        { code: 'workspace.outside', file: link },
      );
// What the sandbox reads, as runSandboxed has it, but for the design's own cache folders (a run hands it those)
const ownReads = (projectDir, { board = false, extra = [] } = {}) =>
  readable({ board, extra, own: [projectDir, ...[path.join(wsRoot(), 'package.json')].filter((f) => !isLink(f))] });
/**
 * The refusal runSandboxed gives a design whose project holds a link to a file or folder it may not read (another
 * project's, or one out of the workspace), or null: for a kept build, looked at before it is used (issue #762), so
 * that a link put in anywhere in the project after the build was kept (a file it imports, its .json, a data file, a
 * folder) is refused as it is when the design runs. A link into the design's own cache folders, which a run lets it
 * read, is refused here too: the kept build is then made again, and the run says. Null where a path can't be followed
 * (the run says why). A design file that is not where one belongs is given designProject's refusal (issue #792).
 * @param {string} file the design's .js, by the path it is named by
 * @param {{ board?: boolean }} [options] board: a board design (the sandbox reads the board engine's packages too)
 * @returns {Error | null}
 */
export function projectLinkOut(file, { board = false } = {}) {
  let named;
  try {
    named = designProject(file).dir; // (where the design file belongs: anywhere else is this refusal, issue #792)
  } catch (e) {
    return e;
  }
  try {
    const projectDir = fs.realpathSync(named);
    const routes = board && routeCache(),
      shared = routes ? [path.resolve(routes)] : [];
    const leads = linkOut(projectDir, ownReads(projectDir, { board, extra: shared }));
    return leads ? linkOutError(leads) : null;
  } catch {
    return null;
  }
}

// The files a reply says the design imported, each by its path inside the project ('objects/box.js', with forward
// slashes), or null where it names one that is not a file of the project. Used for the import hooks' notes (the tool's
// own list, issue #745: notesOf) and for the reply's list, which is untrusted and no more than a cross-check: a file
// outside the project, one that isn't there, or one the hooks never noted, is a reply the runner never makes.
function inProject(urls, project) {
  const top = fileURLToPath(project),
    out = new Set();
  for (const u of urls) {
    let f;
    try {
      f = fileURLToPath(u);
    } catch {
      return null;
    }
    const rel = path.relative(top, f);
    if (!rel || path.isAbsolute(rel) || rel.split(path.sep).includes('..')) return null;
    try {
      if (!fs.statSync(f).isFile()) return null;
    } catch {
      return null;
    }
    out.add(rel.split(path.sep).join('/'));
  }
  return [...out].sort();
}

// The notes the import hooks wrote of the files of the project the design reached (sandbox-hooks.mjs NOTES_FD: the
// tool's own list of what it imported, issue #745), each ended by a NUL; null where the last is cut short
function notesOf(text) {
  const notes = text.split('\0');
  return notes.pop() === '' ? notes : null;
}

// What is wrong with a reply as this run takes it, or null: checkReply's verdict, then whether it names a file it
// imported that is not one of its project's (imports null: inProject) and whether it has a board just where the
// design is a board's
function replyFault(r, board, imports) {
  return (
    checkReply(r) ||
    (imports
      ? null
      : 'it names a file it imported that is not a file of its project, or one the import hooks never saw it reach') ||
    (!board && r.board != null
      ? 'it has a board, and the design is not one'
      : board && r.board == null && !r.error
        ? "a board design's reply has no board"
        : null)
  );
}

/** The form of a stage's key, as the stage cache makes it: a stage's name, a dash and the 64 hex digits of a SHA-256. */
export const STAGE_KEY = /^[a-z][a-z0-9 _-]{0,39}-[0-9a-f]{64}$/;

// How many stages one reply may hand back, and how much text in all (kept.mjs, which the runner keeps to): a reply past
// either is refused whole, since it would fill the disk, or push the design's honest stages out of its folder of the
// cache. Routes likewise.
export { STAGES_MOST, ROUTES_MOST };
// What is wrong with a reply's stages or routes past its cap, or null
const overCap = (o, most, what) => {
  const all = Object.values(o),
    bytes = all.reduce((n, text) => n + Buffer.byteLength(text, 'utf8'), 0);
  if (all.length > most.count) return `it hands back ${all.length} ${what}, more than the ${most.count} a build makes`;
  if (bytes > most.bytes) return `it hands back ${bytes} bytes of ${what}, more than the ${most.bytes} a build makes`;
  return null;
};

/**
 * The file a stage of the cache is kept in, or null when its key would put it anywhere but directly in `dir`.
 * @param {string} dir the stages folder @param {unknown} key @returns {string | null}
 */
export function stageFile(dir, key) {
  if (typeof key !== 'string' || !key) return null;
  const file = path.resolve(dir, `${key}.json`),
    rel = path.relative(path.resolve(dir), file);
  return rel && !path.isAbsolute(rel) && !rel.split(/[\\/]/).includes('..') && path.basename(rel) === rel ? file : null;
}

const plain = (x) =>
  x !== null && typeof x === 'object' && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype;
const point = (p) => Array.isArray(p) && p.length === 3 && p.every((n) => typeof n === 'number' && Number.isFinite(n));
const faceList = (x) => Array.isArray(x) && x.every((f) => Array.isArray(f) && f.every(point));
const PART = { name: 'string', role: 'string', label: 'string', filament: 'string', mirror: 'boolean' },
  PART_FACES = ['solid', 'polygons', 'triangles'];
const REPLY = [
    'parts',
    'read',
    'imports',
    'mechanism',
    'fixings',
    'seats',
    'pins',
    'stages',
    'board',
    'mounted',
    'routes',
  ],
  ERROR = { message: 'string', code: 'string', line: 'number', syntax: 'boolean', resource: 'string' };
// A snap pin the design drew (lib/fixings.mjs designFixings' pins, whose PIN_FIGURES these are): each figure a number
// or null, and how many alike, a whole number from 1. Checked here since cad check works the pin's strain from them
const PIN_FIGURES = ['diameter', 'length', 'lip', 'slot', 'gap', 'lead', 'back', 'head'];
const pinRecord = (x) =>
  plain(x) &&
  Object.keys(x).length === PIN_FIGURES.length + 1 &&
  PIN_FIGURES.every((k) => k in x && (x[k] === null || (typeof x[k] === 'number' && Number.isFinite(x[k])))) &&
  Number.isInteger(x.count) &&
  x.count >= 1;
const fields = (o, kinds) => Object.entries(o).find(([k, x]) => !(k in kinds) || typeof x !== kinds[k]);

/** The form of a route's key, as @rulecad/pcb's route cache makes it: the 64 hex digits of a SHA-256. */
export const ROUTE_KEY = /^[0-9a-f]{64}$/;
// A key JSON.parse keeps as a plain field that Object.assign and the like would take as the object's prototype
const polluting = (x) => {
  for (const stack = [x]; stack.length;) {
    const o = stack.pop();
    if (o === null || typeof o !== 'object') continue;
    if (!Array.isArray(o) && Object.hasOwn(o, '__proto__')) return true;
    for (const v of Array.isArray(o) ? o : Object.values(o)) if (v !== null && typeof v === 'object') stack.push(v);
  }
  return false;
};
// A board's reply: its Circuit JSON (a list of elements, each with its type), and the matrix and source the design gave
function checkBoard(b) {
  if (!plain(b)) return 'its board is not an object';
  const extra = Object.keys(b).find((k) => !['circuit', 'matrix', 'source'].includes(k));
  if (extra) return `its board has a field "${extra}" the runner doesn't send`;
  if (!Array.isArray(b.circuit) || !b.circuit.length || !b.circuit.every((e) => plain(e) && typeof e.type === 'string'))
    return "its board's circuit is not a list of circuit elements";
  if (b.matrix != null && !(plain(b.matrix) || Array.isArray(b.matrix))) return "its board's matrix is not an object";
  if (b.source != null && !plain(b.source)) return "its board's source is not an object";
  if (polluting(b)) return 'its board has a field named __proto__';
  return null;
}

/**
 * What is wrong with a reply from the sandbox's runner, in a few words, or null when it is one the runner makes:
 * `{ parts, read, imports?, mechanism?, fixings?, seats?, pins?, stages? }`, a board design's `{ parts: [], read, imports?, board: {
 * circuit, matrix?, source? }, mounted?, fixings?, routes? }`, or `{ error }`. Its stages no more than `stagesMost` (STAGES_MOST), its
 * routes no more than ROUTES_MOST.
 * @param {unknown} r the child's stdout, parsed
 * @param {{ count: number, bytes: number }} [stagesMost] @returns {string | null}
 */
export function checkReply(r, stagesMost = STAGES_MOST) {
  if (!plain(r)) return 'it is not an object';
  if ('error' in r) {
    if (Object.keys(r).length !== 1 || !plain(r.error)) return 'its error is not one the runner makes';
    const bad = fields(r.error, ERROR);
    return bad
      ? `its error's ${bad[0]} is not one the runner makes`
      : typeof r.error.message !== 'string'
        ? 'its error has no message'
        : null;
  }
  const extra = Object.keys(r).find((k) => !REPLY.includes(k));
  if (extra) return `it has a field "${extra}" the runner doesn't send`;
  if (!Array.isArray(r.parts)) return 'it has no list of parts';
  for (const p of r.parts) {
    if (!plain(p)) return 'a part is not an object';
    const bad = Object.entries(p).find(
      ([k, x]) => !(PART_FACES.includes(k) ? faceList(x) : k in PART && typeof x === PART[k]),
    );
    if (bad) return `a part's ${bad[0]} is not one the runner makes`;
    if (typeof p.name !== 'string' || PART_FACES.some((k) => !(k in p))) return 'a part has no name or no faces';
  }
  if (!Array.isArray(r.read) || !r.read.every((n) => typeof n === 'string'))
    return 'what it read is not a list of names';
  if (r.imports != null && !(Array.isArray(r.imports) && r.imports.every((u) => typeof u === 'string')))
    return 'what it imported is not a list of files';
  if (r.mechanism != null && !plain(r.mechanism)) return 'its mechanism is not an object';
  if (r.fixings != null && !(Array.isArray(r.fixings) && r.fixings.every(plain)))
    return 'its fixings are not a list of findings';
  if (r.pins != null && !(Array.isArray(r.pins) && r.pins.every(pinRecord)))
    return "its pins are not a list of snap pins' figures";
  // (what v.shapes' seat helpers drew, lib/designshapes.mjs: never more than an info finding of its one code)
  if (
    r.seats != null &&
    !(
      Array.isArray(r.seats) &&
      r.seats.every((x) => plain(x) && x.level === 'info' && x.code === 'seat.drawn' && typeof x.text === 'string')
    )
  )
    return 'its seats are not a list of seat.drawn findings';
  if (r.stages != null) {
    if (!plain(r.stages)) return 'its stages are not an object';
    const bad = Object.entries(r.stages).find(([k, text]) => !STAGE_KEY.test(k) || typeof text !== 'string');
    if (bad) return STAGE_KEY.test(bad[0]) ? 'a stage is not text' : "a stage's key is not one the stage cache makes";
    const over = overCap(r.stages, stagesMost, 'slow stages');
    if (over) return over;
  }
  if (r.board != null) {
    const bad = checkBoard(r.board);
    if (bad) return bad;
    if (r.parts.length) return "a board's reply has parts of its own";
  }
  if (r.mounted != null && typeof r.mounted !== 'boolean') return 'its "mounted" is not true or false';
  if (r.routes != null) {
    if (r.board == null) return 'it has routes but no board';
    if (!plain(r.routes)) return 'its routes are not an object';
    const bad = Object.entries(r.routes).find(([k, text]) => !ROUTE_KEY.test(k) || typeof text !== 'string');
    if (bad) return ROUTE_KEY.test(bad[0]) ? 'a route is not text' : "a route's key is not one the route cache makes";
    const over = overCap(r.routes, ROUTES_MOST, 'routes');
    if (over) return over;
  }
  if (r.mechanism != null && polluting(r.mechanism)) return 'its mechanism has a field named __proto__';
  return null;
}

/** Whether designs can be sandboxed here at all: Node has the permission model. */
export const canSandbox = () => !!flag;

/**
 * What cad says before the first design it runs in the sandbox, where Node's permission model doesn't cover the
 * network (before Node 25: no --allow-net to withhold) and only the runner's own locks keep a design off it
 * (sandbox-lock.mjs), or null where Node's model does.
 * @param {string} [version] Node's version, as process.version gives it @returns {string | null}
 */
export function networkWarning(version = process.version) {
  const major = Number(/^v?(\d+)/.exec(version)?.[1]);
  return major < 25
    ? `designs are kept off the network on Node ${major} by rulecad alone, not by Node itself: use Node 25 or above for designs you did not write`
    : null;
}
const warned = new WeakSet(); // (said once for each workspace a run works in: each keeps its own notes, issue #500)

// What a sandbox that stopped without a reply printed, in a few words: Node's own error line where it printed one (its
// stack dump ends in a brace and Node's version), else its last three lines
function lastWords(said) {
  const lines = said.trim().split('\n');
  return (
    lines.find((l) => /^\s*(?:[A-Z]\w*)?Error\b.*:/.test(l))?.trim() ||
    lines.slice(-3).join(' ') ||
    'it printed nothing'
  );
}

// Every process started from here that this command has not yet seen end: a design's sandboxed process, the guard
// (below), a look at the design's memory (processMemory, watchMemory). A command that returned while one of them was
// still running left it behind for a moment in the folder the command ran in, the workspace, and Windows will not move
// or remove a folder a live process sits in: a script that ran `cad check` and removed the folder straight after was
// refused now and then (EPERM, issue #687). The design's own process was always waited for (runSandboxed settles when
// it has closed); the guard and a look in flight were not. So before this command returns it ends each one and waits
// until it has gone (endSandbox): when Node has nothing left to do ('beforeExit', in whatever script uses this
// library), and from the command itself before it exits on an error (lib/cad-command.mjs), which 'beforeExit' never sees.
// A command killed from outside can do none of this: there the guard ends the design's process, as before.
const ours = new Map(); // (each with how it is asked to end: 'kill', or 'close' for one that ends when its input closes)
function ourOwn(child, how = 'kill') {
  if (child.pid == null) return child; // (it never started, as its 'error' says: nothing to wait for)
  ours.set(child, how);
  child.once('exit', () => ours.delete(child));
  return child;
}
// How long a process that ends when its input closes has to go before it is stopped outright, and how long one stopped
// outright is waited for before the command returns without it (rather than never return), in milliseconds
const END_GRACE = 2000,
  END_WAIT = 5000;
// The helpers started from here (the guard, the looks at memory) sit in a folder outside any workspace, never the one
// the command runs in: Node's own, which is there for as long as this command runs and which a running Node holds in
// place anyway. So even where the guard outlives the command (one killed from outside), it holds nothing of the
// workspace. And a program named without its folder (ps, tasklist) is looked for, on Windows, in the working folder it
// is given before the PATH: Node's own, then, not a workspace's, where a file of that name could be waiting. (They are
// started by the full path programs.mjs finds on PATH all the same, which passes over PATH's folders in the workspace.)
const AWAY = path.dirname(process.execPath);

/**
 * End every process the sandbox has started that is still running, and wait until each has gone: a design still
 * running and a look at its memory are stopped outright; the guard is ended by closing its input, and stopped outright
 * if it has not gone within two seconds. A command calls this before it returns, so that nothing of it is left in the
 * workspace's folder, which can then be moved or removed at once (Windows refuses while a process sits in it). Node
 * calls it by itself when a script that used the sandbox has nothing left to do; a command that exits by
 * process.exit() awaits it first. It never rejects, and gives up on a process that will not end after five seconds
 * more.
 * @returns {Promise<void>}
 */
export function endSandbox() {
  const gone = [...ours].map(
    ([child, how]) =>
      new Promise((resolve) => {
        if (child.exitCode != null || child.signalCode != null) return resolve();
        let timer = null;
        const ended = () => {
          clearTimeout(timer);
          resolve();
        };
        const stop = () => {
          try {
            child.kill('SIGKILL');
          } catch {
            // (it has gone already)
          }
          timer = setTimeout(() => {
            ours.delete(child); // (it will not end: left, rather than have the command never return)
            child.removeListener('exit', ended);
            child.unref();
            resolve();
          }, END_WAIT);
        };
        child.once('exit', ended);
        child.ref(); // (the guard doesn't keep the command running: the command waits for it now all the same)
        if (how === 'close' && child.stdin?.writable) {
          if (guard === child) guard = null; // (a design run after this starts a guard of its own)
          child.stdin.end();
          timer = setTimeout(stop, END_GRACE);
        } else stop();
      }),
  );
  return Promise.all(gone).then(() => {});
}
process.on('beforeExit', () => {
  if (ours.size) endSandbox(); // (Node goes on until each has gone, then comes back here with nothing left)
});

// The guard (sandbox-guard.mjs): one small process a command, started with the first design it runs sandboxed, that
// ends every sandboxed process still running when this command ends, however it ends. The time and memory limits are
// kept from here, so a command killed from outside (a closed terminal, a test or CI job stopped) would otherwise leave
// a design that loops for ever running, on a processor core, until someone killed it by hand. It is told of each
// process as it starts and ends, and holds the other end of a pipe from here: when the pipe closes, it ends them.
// Neither it nor its pipe keeps this command running; a command that comes to its own end closes the pipe and waits
// for the guard to go before it returns (endSandbox).
let guard = null;
function guardChild(pid) {
  if (!guard) {
    try {
      guard = spawn(process.execPath, [fileURLToPath(new URL('./sandbox-guard.mjs', import.meta.url))], {
        cwd: AWAY,
        stdio: ['pipe', 'ignore', 'ignore'],
        env: Object.fromEntries(
          ['PATH', 'SystemRoot', 'windir'].filter((k) => process.env[k] != null).map((k) => [k, process.env[k]]),
        ),
        windowsHide: true,
      });
    } catch {
      guard = null;
      return () => {}; // (no guard: the run goes on as before, its limits kept from here)
    }
    const g = ourOwn(guard, 'close');
    g.on('error', () => {
      if (guard === g) guard = null; // (it couldn't start, or has gone: the next run starts another)
    });
    g.on('exit', () => {
      if (guard === g) guard = null;
    });
    g.stdin.on('error', () => {
      if (guard === g) guard = null;
    });
    g.unref();
    g.stdin.unref?.();
  }
  const g = guard,
    say = (line) => {
      try {
        if (g.stdin.writable) g.stdin.write(`${line}\n`);
      } catch {
        // (the guard has gone: nothing to tell it)
      }
    };
  say(`+${pid}`);
  return () => say(`-${pid}`);
}

// How long a design may run and how much memory it may use, in the sandbox. A design with an endless loop would
// otherwise hang every command that builds it, with no word said, and one that fills memory without end would grow
// until the system stopped it, taking other work with it. Past either limit the design's process is stopped, and the
// build fails with design.time or design.memory, naming the design. The time limit was set from the kit's slowest
// example built from nothing: the launcher's in-line action (examples/projects/launcher, its physics and flooded
// frame) took 2210 s, 1766 s of it working, on an 8 GB laptop shared with other work (November 2026), so an hour
// leaves room; the memory limit is the most the design's JavaScript may hold, and its process as a whole may hold
// MEMORY_ROOM more (Node itself, and what lies outside the JavaScript: typed arrays, WebAssembly memory, output not
// yet sent), watched from here. What the design sends back or prints is kept here only up to a bound, so it can't
// fill this process instead. A workspace's cad.config.json that raises a limit above the default is used once the
// workspace is trusted (cad trust), as "sandbox": false is: until then the default holds. A trusted workspace
// ("sandbox": false) runs its designs in the tool's own process, without either limit.
export { DESIGN_TIMEOUT, DESIGN_MEMORY };
/** How much more than the design's memory limit its process as a whole may hold, in megabytes. */
export const MEMORY_ROOM = 512;

/**
 * The time and memory limits a design runs under in the sandbox: CAD_DESIGN_TIMEOUT (seconds) and CAD_DESIGN_MEMORY
 * (megabytes) if set, else cad.config.json's "designTimeout" and "designMemory", else 3600 s and 4096 MB. A value that
 * is not a number above nothing is refused, with what to write, rather than left to run without a limit. A value in
 * cad.config.json above the default is used only once the workspace is trusted; until then the default is, and held
 * says what the workspace asked for.
 * @param {Record<string, string | undefined>} [env] @param {{ designTimeout?: unknown, designMemory?: unknown }} [cfg]
 * @param {() => boolean} [ok] whether the workspace is trusted for what it asks
 * @returns {{ timeout: number, memory: number, held?: { timeout?: number, memory?: number } }} timeout in seconds, memory in megabytes
 */
export function designLimits(env = process.env, cfg = config, ok = () => trusted(cfg)) {
  const held = {};
  const one = (name, key, fallback, unit, least, which) => {
    const fromEnv = env[name] != null && env[name] !== '';
    const raw = fromEnv ? env[name] : cfg[key];
    if (raw == null) return fallback;
    const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
    if (Number.isFinite(n) && n >= least) {
      if (fromEnv || n <= fallback || ok()) return n;
      held[which] = n; // (a cloned workspace can't take the limits away by itself: cad trust)
      return fallback;
    }
    const where = fromEnv ? name : `"${key}" in cad.config.json`;
    throw Object.assign(
      new Error(
        `${where} is ${JSON.stringify(raw)}: it should be a number of ${unit} (at least ${least}), as ${fallback}, the default`,
      ),
      { code: 'design.limit', ...(fromEnv ? {} : { file: 'cad.config.json', path: key }) },
    );
  };
  const timeout = one('CAD_DESIGN_TIMEOUT', 'designTimeout', DESIGN_TIMEOUT, 'seconds', 0.1, 'timeout'),
    memory = Math.round(one('CAD_DESIGN_MEMORY', 'designMemory', DESIGN_MEMORY, 'megabytes', 16, 'memory'));
  return { timeout, memory, ...(Object.keys(held).length ? { held } : {}) };
}
// What a workspace's raised limit, held back until it is trusted, adds to the message of a design stopped at the limit
const heldBack = (n, unit) =>
  n != null
    ? ` (this workspace's cad.config.json asks for ${n} ${unit}: that is used once you trust it, with cad trust)`
    : '';

/**
 * The memory a process holds, in bytes (its resident set: what it has in the machine's memory), or null where that
 * can't be told. Read from /proc on Linux, from ps on other Unix systems and from tasklist on Windows.
 * @param {number} pid
 * @param {(look: import('node:child_process').ChildProcess) => void} [started] given the process that looks, where
 *   one is started (ps, tasklist), for a caller that may want to end it before it answers
 * @returns {Promise<number | null>}
 */
export function processMemory(pid, started) {
  return new Promise((resolve) => {
    if (process.platform === 'linux') {
      try {
        const m = /VmRSS:\s*(\d+)\s*kB/.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'));
        return resolve(m ? Number(m[1]) * 1024 : null);
      } catch {
        return resolve(null);
      }
    }
    const [cmd, args, read] =
      process.platform === 'win32'
        ? [
            'tasklist',
            ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'],
            (t) => /"([\d.,\s\u00a0]+)\s*K"\s*$/m.exec(t)?.[1],
          ]
        : ['ps', ['-o', 'rss=', '-p', String(pid)], (t) => /^\s*(\d+)\s*$/.exec(t)?.[1]];
    const exe = whereIs(cmd); // (by its full path on PATH, never one in the workspace: programs.mjs)
    if (!exe) return resolve(null);
    const look = execFile(exe, args, { cwd: AWAY, windowsHide: true, timeout: 5000 }, (e, text) => {
      const kb = e ? null : read(String(text));
      resolve(kb ? Number(kb.replace(/\D/g, '')) * 1024 : null);
    });
    started?.(ourOwn(look));
  });
}
// How often the design's process's memory is looked at, in milliseconds
const WATCH_EVERY = 250;
// On a Mac, memory the system has squeezed (compressed) or set aside on disk leaves the resident set, so a process can
// hold far more than ps says once the machine is short of memory: footprint (the Mac's own tool) counts it, once a
// second as it runs
const FOOTPRINT = '/usr/bin/footprint';
/**
 * Look at a process's memory until told to stop, and call over() once it holds more than most bytes.
 * @param {number} pid @param {number} most @param {() => void} over @returns {() => void} stops looking
 */
function watchMemory(pid, most, over) {
  let looking = false,
    ended = false,
    look = null; // (the look in flight, where it is a process)
  const past = (held) => {
    if (!ended && held != null && held > most) {
      ended = true;
      over();
    }
  };
  const every = setInterval(() => {
    if (looking || ended) return;
    looking = true;
    processMemory(pid, (p) => {
      look = p;
    }).then((held) => {
      looking = false;
      look = null;
      past(held);
    });
  }, WATCH_EVERY);
  every.unref();
  let deep = null;
  if (process.platform === 'darwin' && fs.existsSync(FOOTPRINT)) {
    deep = spawn(FOOTPRINT, ['--sample', '1', '--noCategories', '-f', 'bytes', '-p', String(pid)], {
      cwd: AWAY,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    deep.on('error', () => {}); // (without it, ps alone)
    ourOwn(deep);
    let text = '';
    deep.stdout.on('data', (b) => {
      text += b;
      const lines = text.split('\n');
      text = lines.pop();
      for (const l of lines) past(Number(/^\s*phys_footprint:\s*(\d+)\s*B/.exec(l)?.[1] ?? NaN) || null);
    });
    deep.unref();
    deep.stdout.unref?.();
  }
  return () => {
    ended = true;
    clearInterval(every);
    look?.kill(); // (its answer is no longer wanted, and the command waits for every process it started: endSandbox)
    if (deep && deep.exitCode == null) deep.kill();
  };
}
// The most of what the design prints that is kept, to pass on after it (its last lines: a crash's own words are there)
const PRINT_KEPT = 1 << 20;
// What Node prints as it stops a process whose JavaScript ran out of the memory it may hold (V8's own words)
const HEAP_DEATH = /JavaScript heap out of memory|Reached heap limit|Ineffective mark-compacts near heap limit/;

/**
 * Run a design's main(values) in the sandbox: { parts, read, mechanism, fixings } as the build makes them, and for a
 * board design (board set) its { board: { circuit, matrix?, source? }, mounted } too, parts empty: the tool makes the
 * board's solid from its circuit.
 * The design shares the runner's process and can print anything, so every field of the reply is checked as untrusted
 * input (checkReply), and only stage and route files of the caches are written from it.
 * @param {object} request
 * @param {{ js: string }} request.d the design
 * @param {object} request.values @param {object} request.meta the .json's parts
 * @param {'jscad' | 'manifold'} [request.engine] v.ops's booleans
 * @param {string[]} [request.optional] names main may read that aren't among the values (the display's own inputs)
 * @param {{ dir: string, salt: string, get: (k: string) => string | undefined, put: (k: string, text: string) => void } | null} [request.stages] where a lamina's slow stages are kept: the child reads them from this design's own folder of the cache, dir (it may read the workspace), and hands back what it made, which is written there
 * @param {{ frames?: object, fixings?: { sets?: object, printer?: object, material?: string | null } | null }} [request.bound] what the design's helpers are bound to: frames, the workspace's profile sets (lib/frames-context.mjs framesContext); fixings, what v.fixings is bound to (design.mjs fixingsContext), whose calls come back as fixings. A board's v.pcb.mountHole reads fixings.sets too
 * @param {{ routes?: { dir: string, shared?: string | null, put: (k: string, text: string) => void } | null } | null} [request.board] set for a board design (engine pcb): routes, where the autorouter's results are kept (the child reads this design's own folder, dir, then the route cache the tool's own process writes, shared; what it routes is handed back and put in dir only)
 * @param {string[]} [request.read] more folders the sandbox may read (a copy of a workspace held in memory)
 * @param {string | null} [request.runner] the script the sandbox runs in place of sandbox-run.mjs (tests: a runner that fails), a file the sandbox may read
 * @returns {Promise<{ parts: object[], read: Set<string>, imports: string[], mechanism: object | null, fixings: object[] | null, board?: { circuit: object[], matrix?: object, source?: object }, mounted?: boolean }>}
 *   imports: the files of its project the design imported, each by its path inside the project ('objects/box.js')
 */
export function runSandboxed({
  d,
  values,
  meta,
  engine = 'jscad',
  optional = [],
  stages = null,
  bound = {},
  board = null,
  read: more = [],
  runner = null,
}) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const routes = board?.routes?.shared ? [path.resolve(board.routes.shared)] : []; // (a route cache the user put outside the workspace, RULECAD_ROUTE_CACHE: read there, or every build routes again)
  let limits;
  try {
    limits = designLimits();
  } catch (e) {
    return Promise.reject(located(e, d.js, 'design.limit'));
  }
  if (!warned.has(workspace())) {
    warned.add(workspace());
    const w = networkWarning();
    if (w) workspace().note(`Note: ${w}`);
  }
  // (real paths: Node names an imported file by where it really is, so a workspace reached through a link still matches.
  // The project is the folder the design is in by its name, <project>/objects/<name>.js, as the tool keys its kept build
  // on (design-reads.mjs projectDigest), not the folder above where its file really is: a project whose objects folder
  // is a link to the project itself would make that the folder of every project, issue #745. A design file anywhere
  // else, directly in projects/<name>/ say, whose "project" would be every project, is refused, issue #792; `more` is
  // a copy of a workspace, whose projects folder counts as the workspace's own)
  let named;
  try {
    named = designProject(d.js, { also: more }).dir;
  } catch (e) {
    return Promise.reject(e);
  }
  const projectDir = fs.realpathSync(named),
    js = fs.realpathSync(d.js),
    project = pathToFileURL(projectDir + path.sep).href;
  // A design file, or a folder on its way from the workspace, that is a link to anything outside its own project is
  // stopped here, before it runs (issue #762): the project folder itself a link (to another project: the sandbox would
  // read that one), or the design file or its objects folder a link out of the project (to another project, to a file
  // in projects/ or at the top of the workspace: the folder two above where it leads would be read)
  const linked = linkOnWay(named, d.js, js, projectDir);
  if (linked) return Promise.reject(linkedError(linked, named));
  // Of the workspace, the sandbox reads only the design's project, the package.json that says its files are ES
  // modules, and the design's own folders of the caches: not the workspace's other projects
  // Node's permission model follows a link wherever it leads, and a design can get Node's fs by way of a package's
  // code (sandbox-lock.mjs): so a cache folder holding a link is not read at all (every stage a miss), the workspace's
  // package.json only where it is no link, and a link anywhere in the project (its node_modules too) must lead to a
  // folder the sandbox reads anyway, never to another project or out of the workspace (linksIn)
  const own = [
    projectDir,
    ...[path.join(wsRoot(), 'package.json')].filter((f) => !isLink(f)),
    ...[stages?.dir, board?.routes?.dir]
      .filter(Boolean)
      .map((dir) => ownFolder(path.resolve(dir)))
      .filter((dir) => dir && !holdsLink(dir)),
  ].filter(Boolean);
  const reads = readable({ board: !!board, extra: [...more, ...routes], own });
  // (the key that vouches for the caches as the user's own must never be where a design may read it: cache-file.mjs)
  const keyFile = cacheKeyFile(),
    seen = reads.find((r) => isWithin(keyFile, r));
  if (seen)
    return Promise.reject(
      Object.assign(
        new Error(
          `cad's cache key, ${keyFile}, is inside ${seen}, which a design may read, so the design isn't run: a design that read it could pass off results of its own as cad's. Keep the key outside the workspace and the packages (CAD_CACHE_KEY names its file)`,
        ),
        { code: 'workspace.outside', file: keyFile },
      ),
    );
  const leads = linkOut(projectDir, reads);
  if (leads) return Promise.reject(linkOutError(leads));
  const args = [
    flag,
    `--max-old-space-size=${limits.memory}`,
    ...reads.map((p) => `--allow-fs-read=${p}`),
    ...(inThread ? [] : ['--allow-worker']),
    '--import',
    pathToFileURL(path.join(here, 'sandbox-preload.mjs')).href,
    runner || path.join(here, 'sandbox-run.mjs'),
  ];
  // The child gets none of this process's environment but what Node needs to start: tokens and keys stay out of it
  const env = Object.fromEntries(
    ['PATH', 'SystemRoot', 'windir', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'LC_ALL', 'PHYS_DEBUG', 'LAMINA_TIMES']
      .filter((k) => process.env[k] != null)
      .map((k) => [k, process.env[k]]),
  );
  return new Promise((resolve, reject) => {
    const child = ourOwn(
      spawn(process.execPath, args, {
        stdio: ['pipe', 'pipe', 'pipe', 'pipe'], // (the last: the import hooks' notes, NOTES_FD)
        env: { ...env, CAD_SANDBOX_PROJECT: project, NODE_NO_WARNINGS: '1' },
      }),
    ); // (its stderr is passed on: what the design prints, not Node's notes on its own flags)
    const unguard = child.pid ? guardChild(child.pid) : () => {}; // (it ends when this command does)
    const MB = 1024 * 1024,
      memoryMessage = (what) =>
        `the design ${what}, so it was stopped: it may make shapes or lists without end. If it needs more, raise the limit: "designMemory" (megabytes) in cad.config.json, or CAD_DESIGN_MEMORY${heldBack(limits.held?.memory, 'MB')}`;
    // What it sends back is kept up to what its JavaScript could hold (a reply is made there), and never past the
    // longest text this process can read; what it prints, only its last PRINT_KEPT bytes
    const replyMost = Math.min(limits.memory * MB, bufferConstants.MAX_STRING_LENGTH);
    const out = [],
      err = [],
      noteBytes = [];
    let sent = 0,
      kept = 0,
      dropped = 0,
      over = null; // (why the process was stopped: 'time', 'memory', 'reply')
    const stop = (why) => {
      if (over) return;
      over = why;
      child.kill('SIGKILL');
    };
    child.stdout.on('data', (b) => {
      if (over) return;
      sent += b.length;
      if (sent > replyMost) return stop('reply');
      out.push(b);
    });
    child.stdio[NOTES_FD].on('data', (b) => {
      if (over) return;
      sent += b.length;
      if (sent > replyMost) return stop('reply');
      noteBytes.push(b);
    });
    child.stderr.on('data', (b) => {
      err.push(b);
      kept += b.length;
      while (kept - err[0].length >= PRINT_KEPT) {
        kept -= err[0].length;
        dropped += err.shift().length;
      }
    });
    // The time limit: past it the process is stopped outright (a design can't catch SIGKILL, nor delay it with a loop)
    // (a timer holds at most about 24 days: a longer limit would fire at once, so it waits that long instead)
    const timer = setTimeout(() => stop('time'), Math.min(limits.timeout * 1000, 2 ** 31 - 1));
    // The memory of the process as a whole, looked at from here (the design can't stop that)
    const unwatch = watchMemory(child.pid, (limits.memory + MEMORY_ROOM) * MB, () => stop('memory'));
    const done = () => {
      clearTimeout(timer);
      unwatch();
      unguard();
    };
    // Why the process was stopped from here, said as an error naming the design and the limit
    const stopped = (why) =>
      why === 'time'
        ? located(
            new Error(
              `the design ran for longer than ${limits.timeout} s, so it was stopped: it may loop for ever. If it is only slow, raise the limit: "designTimeout" (seconds) in cad.config.json, or CAD_DESIGN_TIMEOUT${heldBack(limits.held?.timeout, 's')}`,
            ),
            d.js,
            'design.time',
          )
        : located(
            new Error(
              memoryMessage(
                why === 'memory'
                  ? `held more than ${limits.memory + MEMORY_ROOM} MB in all (${limits.memory} MB for its JavaScript, and ${MEMORY_ROOM} MB more for the rest: typed arrays, WebAssembly memory, output)`
                  : `sent back more than ${Math.floor(replyMost / MB)} MB, more than a reply it could make`,
              ),
            ),
            d.js,
            'design.memory',
          );
    child.on('error', (e) => {
      done();
      reject(e);
    });
    // A process that ends before it has read its request (it couldn't start, or this Node can't run it) closes the
    // pipe the request goes down, and the write fails: that is said, as any other end without a reply is, when it closes
    child.stdin.on('error', () => {});
    child.on('close', (status, signal) => {
      done();
      if (over) return reject(stopped(over));
      let r, notes;
      try {
        r = JSON.parse(Buffer.concat(out).toString('utf8'));
        notes = notesOf(Buffer.concat(noteBytes).toString('utf8'));
      } catch {
        // No reply: the process stopped before it gave one. Node's own words say whether it ran out of memory
        const said = Buffer.concat(err).toString('utf8');
        if (HEAP_DEATH.test(said))
          return reject(
            located(
              new Error(memoryMessage(`used more than the ${limits.memory} MB of memory it may`)),
              d.js,
              'design.memory',
            ),
          );
        return reject(
          located(
            new Error(
              `the design's sandbox stopped (${status != null ? `exit code ${status}` : `signal ${signal}`}) before it sent back the design's shapes: ${lastWords(said)}`,
            ),
            d.js,
            'design.sandbox',
          ),
        );
      }
      if (dropped) process.stderr.write(`(the design printed ${dropped} bytes more before this, not kept)\n`);
      if (err.length) process.stderr.write(Buffer.concat(err)); // what the design printed
      // What it imported: what the import hooks noted (each a file of the project, the design's own left out), with the
      // reply's list as no more than a cross-check: a file it names that the hooks didn't note is a reply cad never makes
      const itself = path.relative(projectDir, js).split(path.sep).join('/'),
        noted = notes && inProject(notes, project),
        said = plain(r) && Array.isArray(r.imports) ? inProject(r.imports, project) : [],
        imports = noted && said && said.every((f) => noted.includes(f)) ? noted.filter((f) => f !== itself) : null;
      const wrong = replyFault(r, !!board, imports); // (every field is untrusted: see checkReply)
      if (wrong)
        return reject(
          located(
            new Error(
              `the design's reply was not one rulecad makes (${wrong}), so none of it was used and nothing it sent was written. A design gives back its shapes from main(v); one that writes to the process's output itself or ends the process is refused`,
            ),
            d.js,
            'design.sandbox',
          ),
        );
      if (r.error)
        return reject(
          located(
            Object.assign(new Error(refused(r.error)), {
              code: r.error.code,
              ...(r.error.line ? { line: r.error.line } : {}),
              ...(r.error.syntax ? { name: 'SyntaxError' } : {}),
            }),
            d.js,
            r.error.code || 'design.run',
          ),
        );
      if (stages) for (const [k, text] of Object.entries(r.stages || {})) stages.put(k, text);
      if (board?.routes) for (const [k, text] of Object.entries(r.routes || {})) board.routes.put(k, text);
      resolve({
        parts: r.parts.map(({ solid, ...p }) => ({ ...p, geometry: fromFaces(solid) })),
        read: new Set(r.read),
        imports,
        mechanism: r.mechanism || null,
        fixings: r.fixings || null,
        seats: r.seats || null,
        pins: r.pins || null,
        ...(board ? { board: r.board, mounted: r.mounted === true } : {}),
      });
    });
    child.stdin.end(
      JSON.stringify({
        js: `${pathToFileURL(js).href}?t=${fs.statSync(js).mtimeMs}`,
        values,
        meta,
        engine,
        optional,
        // (each folder with the files in it the tool vouches for as the user's own, by their text's hash: keptHeads)
        ...(stages
          ? {
              stages: {
                dir: ownFolder(path.resolve(stages.dir)),
                salt: stages.salt,
                heads: keptHeads(path.resolve(stages.dir)),
              },
            }
          : {}),
        bound,
        ...(board
          ? {
              board: {
                ...(board.routes
                  ? {
                      routes: [
                        { dir: board.routes.dir },
                        // (the route cache the tool's own process writes: each file vouched for under the one name a
                        // route has wherever that cache is, design.mjs routeName)
                        { dir: board.routes.shared, nameOf: board.routes.nameOf },
                      ]
                        .filter((r) => r.dir)
                        .map((r) => ({
                          dir: ownFolder(path.resolve(r.dir)),
                          heads: keptHeads(path.resolve(r.dir), r.nameOf),
                        }))
                        .filter((r) => r.dir),
                    }
                  : {}),
              },
            }
          : {}),
      }),
    );
  });
}
