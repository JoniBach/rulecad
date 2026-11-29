// Designs are code. A JSCAD design runs in a sandbox: another Node process with the permission model on. What that
// promises, whatever the design does: it can't write or delete files, start programs or workers, or load addons, and
// it reads only the workspace and the packages designs use. That much is Node's own boundary.
// On top of it, to keep a design to making shapes: an import hook (sandbox-hooks.mjs) lets it import only
// @jscad/modeling, @rulecad/shapes, @rulecad/flexures, @rulecad/gears, @rulecad/motors, @rulecad/frames, @rulecad/fixings and
// files in its own project (no node: modules); the runner
// takes away fetch and its kin and process's own ways to Node's modules; and it is started with none of this
// process's environment (no tokens). Those close the ordinary roads to the network, not every one: before Node 25
// the permission model doesn't cover the network, so a design written to get round them might still reach it, and
// read the workspace as it does. So: run only designs you trust, as with any code.
// It gets its values as data and sends back its parts' faces. A workspace that trusts its designs sets
// "sandbox": false in cad.config.json (or CAD_TRUST=1).
// Board designs (engine pcb) run here too, with the board engine: the sandbox may then also read @rulecad/pcb and what
// it loads (tscircuit's packages), the design gets v.pcb as it would in the tool's process (v.pcb.mount reads the
// workspace's thread sets, handed in as data), the runner builds the board's Circuit JSON, and the reply carries it
// (with the keyboard matrix and a cloned board's source) for the tool to check and make the board's solid and files
// from. The autorouter's results come back the same way as a lamina's stages, for the tool to keep.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import * as nodeModule from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { WS, TOOL, config, paths, trusted } from './workspace.mjs';
import { fromFaces } from './parts.mjs';
import { located } from './errors.mjs';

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

// What the sandbox may read: the workspace, and the packages designs and the runner load (wherever npm put them), and
// what those load in turn (@rulecad/frames sizes a beam's operations through @rulecad/fixings)
function readable({ board = false, extra = [] } = {}) {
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
  const fromWs = path.join(WS, 'package.json'),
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
    WS,
    TOOL,
    ...[...up(WS), ...up(TOOL)].filter((d) => fs.existsSync(d)),
    ...[
      '@jscad/modeling',
      '@rulecad/shapes',
      '@rulecad/flexures',
      '@rulecad/gears',
      '@rulecad/motors',
      '@rulecad/frames',
      '@rulecad/fixings',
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
        .flatMap((d) => [d, real(d)])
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
// probe"), as a file directly in the stages folder (stageFile). A reply that is not one the runner makes is refused
// whole, with nothing written.

/** The form of a stage's key, as the stage cache makes it: a stage's name, a dash and the 64 hex digits of a SHA-256. */
export const STAGE_KEY = /^[a-z][a-z0-9 _-]{0,39}-[0-9a-f]{64}$/;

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
const REPLY = ['parts', 'read', 'mechanism', 'fixings', 'stages', 'board', 'mounted', 'routes'],
  ERROR = { message: 'string', code: 'string', line: 'number', syntax: 'boolean', resource: 'string' };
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
 * `{ parts, read, mechanism?, fixings?, stages? }`, a board design's `{ parts: [], read, board: { circuit, matrix?,
 * source? }, mounted?, fixings?, routes? }`, or `{ error }`.
 * @param {unknown} r the child's stdout, parsed @returns {string | null}
 */
export function checkReply(r) {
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
  if (r.mechanism != null && !plain(r.mechanism)) return 'its mechanism is not an object';
  if (r.fixings != null && !(Array.isArray(r.fixings) && r.fixings.every(plain)))
    return 'its fixings are not a list of findings';
  if (r.stages != null) {
    if (!plain(r.stages)) return 'its stages are not an object';
    const bad = Object.entries(r.stages).find(([k, text]) => !STAGE_KEY.test(k) || typeof text !== 'string');
    if (bad) return STAGE_KEY.test(bad[0]) ? 'a stage is not text' : "a stage's key is not one the stage cache makes";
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
  }
  if (r.mechanism != null && polluting(r.mechanism)) return 'its mechanism has a field named __proto__';
  return null;
}

/** Whether designs can be sandboxed here at all: Node has the permission model. */
export const canSandbox = () => !!flag;

// How long a design may run and how much memory it may use, in the sandbox. A design with an endless loop would
// otherwise hang every command that builds it, with no word said, and one that fills memory without end would grow
// until the system stopped it, taking other work with it. Past either limit the design's process is stopped, and the
// build fails with design.time or design.memory, naming the design. The time limit was set from the kit's slowest
// example built from nothing: the launcher's in-line action (examples/projects/launcher, its physics and flooded
// frame) took 2210 s, 1766 s of it working, on an 8 GB laptop shared with other work (November 2026), so an hour
// leaves room; the memory limit is the most the design's JavaScript may hold. A trusted workspace
// ("sandbox": false) runs its designs in the tool's own process, without either limit.
/** The time a design may run in the sandbox unless the workspace says otherwise, in seconds. */
export const DESIGN_TIMEOUT = 3600;
/** The memory a design's JavaScript may hold in the sandbox unless the workspace says otherwise, in megabytes. */
export const DESIGN_MEMORY = 4096;

/**
 * The time and memory limits a design runs under in the sandbox: CAD_DESIGN_TIMEOUT (seconds) and CAD_DESIGN_MEMORY
 * (megabytes) if set, else cad.config.json's "designTimeout" and "designMemory", else 3600 s and 4096 MB. A value that
 * is not a number above nothing is refused, with what to write, rather than left to run without a limit.
 * @param {Record<string, string | undefined>} [env] @param {{ designTimeout?: unknown, designMemory?: unknown }} [cfg]
 * @returns {{ timeout: number, memory: number }} timeout in seconds, memory in megabytes
 */
export function designLimits(env = process.env, cfg = config) {
  const one = (name, key, fallback, unit, least) => {
    const fromEnv = env[name] != null && env[name] !== '';
    const raw = fromEnv ? env[name] : cfg[key];
    if (raw == null) return fallback;
    const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
    if (Number.isFinite(n) && n >= least) return n;
    const where = fromEnv ? name : `"${key}" in cad.config.json`;
    throw Object.assign(
      new Error(
        `${where} is ${JSON.stringify(raw)}: it should be a number of ${unit} (at least ${least}), as ${fallback}, the default`,
      ),
      { code: 'design.limit', ...(fromEnv ? {} : { file: 'cad.config.json', path: key }) },
    );
  };
  return {
    timeout: one('CAD_DESIGN_TIMEOUT', 'designTimeout', DESIGN_TIMEOUT, 'seconds', 0.1),
    memory: Math.round(one('CAD_DESIGN_MEMORY', 'designMemory', DESIGN_MEMORY, 'megabytes', 16)),
  };
}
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
 * @param {{ salt: string, get: (k: string) => string | undefined, put: (k: string, text: string) => void } | null} [request.stages] where a lamina's slow stages are kept: the child reads them from the cache (it may read the workspace) and hands back what it made, which is written here
 * @param {{ frames?: object, fixings?: { sets?: object, printer?: object, material?: string | null } | null }} [request.bound] what the design's helpers are bound to: frames, the workspace's profile sets (lib/frames.mjs framesContext); fixings, what v.fixings is bound to (design.mjs fixingsContext), whose calls come back as fixings. A board's v.pcb.mount reads fixings.sets too
 * @param {{ routes?: { dir: string, put: (k: string, text: string) => void } | null } | null} [request.board] set for a board design (engine pcb): routes, where the autorouter's results are kept (the child reads the folder; what it routes is handed back and put here)
 * @param {string[]} [request.read] more folders the sandbox may read (a copy of a workspace held in memory)
 * @returns {Promise<{ parts: object[], read: Set<string>, mechanism: object | null, fixings: object[] | null, board?: { circuit: object[], matrix?: object, source?: object }, mounted?: boolean }>}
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
}) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const routes = board?.routes?.dir ? [path.resolve(board.routes.dir)] : []; // (a route cache the user put outside the workspace, RULECAD_ROUTE_CACHE: read there, or every build routes again)
  let limits;
  try {
    limits = designLimits();
  } catch (e) {
    return Promise.reject(located(e, d.js, 'design.limit'));
  }
  const args = [
    flag,
    `--max-old-space-size=${limits.memory}`,
    ...readable({ board: !!board, extra: [...more, ...routes] }).map((p) => `--allow-fs-read=${p}`),
    ...(inThread ? [] : ['--allow-worker']),
    '--import',
    pathToFileURL(path.join(here, 'sandbox-preload.mjs')).href,
    path.join(here, 'sandbox-run.mjs'),
  ];
  // (real paths: Node names an imported file by where it really is, so a workspace reached through a link still matches)
  const js = fs.realpathSync(d.js),
    project = pathToFileURL(path.dirname(path.dirname(js)) + path.sep).href,
    stagesDir = paths.cache('stages');
  // The child gets none of this process's environment but what Node needs to start: tokens and keys stay out of it
  const env = Object.fromEntries(
    ['PATH', 'SystemRoot', 'windir', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'LC_ALL', 'PHYS_DEBUG', 'LAMINA_TIMES']
      .filter((k) => process.env[k] != null)
      .map((k) => [k, process.env[k]]),
  );
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...env, CAD_SANDBOX_PROJECT: project, NODE_NO_WARNINGS: '1' },
    }); // (its stderr is passed on: what the design prints, not Node's notes on its own flags)
    const out = [],
      err = [];
    child.stdout.on('data', (b) => out.push(b));
    child.stderr.on('data', (b) => err.push(b));
    // The time limit: past it the process is stopped outright (a design can't catch SIGKILL, nor delay it with a loop)
    // (a timer holds at most about 24 days: a longer limit would fire at once, so it waits that long instead)
    let late = false;
    const timer = setTimeout(
      () => {
        late = true;
        child.kill('SIGKILL');
      },
      Math.min(limits.timeout * 1000, 2 ** 31 - 1),
    );
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', () => {
      clearTimeout(timer);
      if (late)
        return reject(
          located(
            new Error(
              `the design ran for longer than ${limits.timeout} s, so it was stopped: it may loop for ever. If it is only slow, raise the limit: "designTimeout" (seconds) in cad.config.json, or CAD_DESIGN_TIMEOUT`,
            ),
            d.js,
            'design.time',
          ),
        );
      let r;
      try {
        r = JSON.parse(Buffer.concat(out).toString('utf8'));
      } catch {
        // No reply: the process stopped before it gave one. Node's own words say whether it ran out of memory
        const said = Buffer.concat(err).toString('utf8');
        if (HEAP_DEATH.test(said))
          return reject(
            located(
              new Error(
                `the design used more than the ${limits.memory} MB of memory it may, so it was stopped: it may make shapes or lists without end. If it needs more, raise the limit: "designMemory" (megabytes) in cad.config.json, or CAD_DESIGN_MEMORY`,
              ),
              d.js,
              'design.memory',
            ),
          );
        return reject(
          located(
            new Error(`the design's sandbox stopped: ${said.trim().split('\n').slice(-3).join(' ') || 'no output'}`),
            d.js,
            'design.sandbox',
          ),
        );
      }
      if (err.length) process.stderr.write(Buffer.concat(err)); // what the design printed
      const wrong =
        checkReply(r) ||
        (!board && r.board != null
          ? 'it has a board, and the design is not one'
          : board && r.board == null && !r.error
            ? "a board design's reply has no board"
            : null); // (every field is untrusted: see checkReply)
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
        mechanism: r.mechanism || null,
        fixings: r.fixings || null,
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
        ...(stages ? { stages: { dir: stagesDir, salt: stages.salt } } : {}),
        bound,
        ...(board ? { board: { ...(board.routes ? { routes: path.resolve(board.routes.dir) } : {}) } } : {}),
      }),
    );
  });
}
