// What a change moves in the things the kit's examples draw: every example object and assembly (each workspace's
// projects, in examples/ and the create-rulecad template and machines) built at two commits, and what differs, listed
// as a table for the pull request:
//   - each variable's value;
//   - each part's volume, its size, where its box's lowest corner is ("moved"), its centre (the centre of its volume)
//     and its spread (how its volume lies about that centre: the second moments over the volume, in mm²), so a part
//     slid or turned is a row, and so is a hole drawn somewhere else in it, which moves the part's centre or spread;
//   - each hole and seat v.fixings drew: its figures and the way it goes in (into: '-z'). v.fixings keeps no hole's
//     position, so a moved hole shows as its part's centre or spread;
//   - in an assembly (in its default pose), where each part it places sits and which way it faces: its box's lowest
//     corner, its centre and its spread as placed, so a part slid or turned in the assembly is a row.
//
//   node scripts/dimension-diff.mjs [from] [to]
// USAGE, below, gives the options and the exit codes, and --help prints it. Anything else on the command line is refused
// before a file is read, built or removed: a misspelt --only once read its value as a commit and compared nothing.
//
// The summary's counts add up: every object is made from the same files at both commits, built again alike, differs,
// or is not compared; each one not compared is listed with why (left out with --skip, not measured at a commit, stopped
// for its memory, or its build fails the same way at both commits, with the message). An object whose build fails at
// one commit only, or fails differently, is a row: it differs.
//
// What is built first: the commit under test (to), then the one it is compared with (from), so the next run, whose
// base this commit is, finds it kept already. And cheapest first, by how long each object took when it was last built
// (kept in .cache/dimension-diff/times.json by name): the quick objects of both commits, then the slow ones of both,
// so a run stopped part-way has compared every quick object. The summary's first line says how many of how many were
// compared, and lists the objects that were not.
//
// Fast when nothing changed: an object (or an assembly) is known by everything it is built from (the kit's code and
// rules, its workspace's rules and its own project's files, by git's hashes), and its measures are kept in
// .cache/dimension-diff/ by that (and by MEASURES, which changes when what is measured does). An object made from the
// same files at both commits is the same by construction and isn't built at all; one built before is read back. Only
// what changed is built: from a copy of that commit's files under the system's temporary folder (git archive, never a
// worktree; DIMENSION_DIFF_TMP names another folder).
//
// Dependencies: each commit is built with the dependencies its own package-lock.json names, so a new JSCAD or manifold
// shows as a difference. A commit whose lock is the one this checkout installed uses this checkout's node_modules; for
// any other lock, `npm ci` installs it once into the temporary folder (only what the packages need to run, no install
// scripts; about 20 s and 900 MB), kept by the lock's hash and used by every copy with that lock. When that install
// fails, or DIMENSION_DIFF_SAME_DEPS=1 asks for it to be skipped, the commit is built with this checkout's dependencies
// instead, its measures are not kept, and the summary says so: a change in a dependency then does not show.
// A copy is known by its files and the dependencies it links to, so two checkouts never share one (a copy made by a
// checkout since removed would link to nothing, and every build in it would fail); a copy whose links no longer lead
// anywhere is made again.
//
// Memory: a cold build of the showcase's optimisations and the launcher's staged physics is the slow and large part
// (one optimisation held 3.5 GB within four minutes on a laptop, most of it outside the V8 heap, so a heap cap does not
// bound it). So those results, which cad keys by the code and the inputs that decide them, are shared by both commits
// and kept between runs (.cache/dimension-diff/slow/: copied into each workspace's own .cache before its builds and
// back after, as cad reads and writes them only in a plain folder inside the workspace); and a worker whose memory has passed DIMENSION_DIFF_RSS_MB
// (2048 by default) after a build hands the rest of its list to a fresh one, so no build carries an earlier one's.
// One build can still outgrow the machine on its own: a thread in each worker reads the process's memory every 0.2 s
// (it runs while the build holds the main thread) and stops the worker past DIMENSION_DIFF_LIMIT_MB (by default half
// the machine's memory, shared by the --jobs workers). That object is reported "not measured" with the memory it held, kept so
// later runs at the same limit skip it, and the rest of the list goes on in a fresh worker. A lost runner keeps
// nothing, where a stopped build costs one object.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { startedDirectly } from './started.mjs';

export const USAGE = `node scripts/dimension-diff.mjs [from] [to]

  from              the commit to compare with (HEAD, if not given)
  to                the commit under test, or . for the working tree (.). The table is printed at the end
  --md              the table as Markdown, for a pull request
  --json            every difference as JSON
  --only <text>     only objects whose name (workspace/project/object) holds the text
  --skip <text>     objects whose name holds the text are not built, and are listed as not measured (given more than
                    once, each); one made from the same files at both commits is still known to be the same
  --jobs <n>        builds at once (4)
  --out <file>      the Markdown summary, written afresh each time an object is compared, and when the run is stopped
                    (SIGTERM, SIGINT): a run that does not finish still leaves the rows it compared
  --status <file>   the same as JSON: { state, compared, total, differ, notMeasured, ... }
  --fail            exit 1 when anything differs (a step that must move nothing)
  --clean           remove every copy of a commit and every set of dependencies this script keeps in the system's
                    temporary folder, and stop (copies untouched for a day are removed at every run's start)
  --help            print this, and do nothing else

Exit 1  with --fail, when anything differs.
Exit 2  when an object that was meant to be compared was not (stopped for its memory, or the run stopped before it got
        there). Objects left out with --skip, and those whose build fails the same way at both commits, don't count.
Exit 3  when the command line holds something this does not know: nothing was compared.
Exit 0  otherwise. A commit that is not there (a first push) exits 0, and says so.`;

/**
 * The command line, read strictly: an option it does not know is refused, never passed over.
 * @param {string[]} args
 */
export function parseArgs(args) {
  const o = {
    from: 'HEAD',
    to: '.',
    only: /** @type {string | undefined} */ (undefined),
    skip: /** @type {string[]} */ ([]),
    jobs: 4,
    out: /** @type {string | undefined} */ (undefined),
    status: /** @type {string | undefined} */ (undefined),
    md: false,
    json: false,
    fail: false,
    clean: false,
    help: false,
  };
  const commits = [];
  const refuse = (why) => {
    throw new Error(`${why}, so the dimension diff stopped before it began. Its usage:`);
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (['--md', '--json', '--fail', '--clean'].includes(a)) o[a.slice(2)] = true;
    else if (['--only', '--skip', '--jobs', '--out', '--status'].includes(a)) {
      const v = args[++i];
      if (!v || v.startsWith('-')) refuse(`${a} needs a value after it`);
      if (a === '--skip') o.skip.push(v);
      else if (a !== '--jobs') o[a.slice(2)] = v;
      else if (/^[1-9]\d*$/.test(v)) o.jobs = Number(v);
      else refuse(`--jobs is how many builds at once, a whole number from 1 (got ${JSON.stringify(v)})`);
    } else if (a.startsWith('-')) refuse(`this script does not know ${JSON.stringify(a)}`);
    else if (commits.length === 2) refuse(`it compares two commits, and ${JSON.stringify(a)} would be a third`);
    else commits.push(a);
  }
  const [from = o.from, to = o.to] = commits;
  return { ...o, from, to };
}

export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const LOCK = 'package-lock.json';
const SCOPE = ['packages', 'examples', 'package.json', LOCK];
const git = (args, input) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, ...(input != null ? { input } : {}) });
const sha = (x) =>
  crypto
    .createHash('sha256')
    .update(typeof x === 'string' ? x : JSON.stringify(x))
    .digest('hex');

/**
 * A commit's files in scope, as git knows them: path to blob hash. "." is the working tree (what git tracks, and new
 * files it doesn't ignore), hashed as git would.
 * @param {string} rev @returns {Map<string, string>}
 */
export function treeOf(rev) {
  const out = new Map();
  if (rev === '.') {
    const files = git(['ls-files', '-co', '--exclude-standard', '--', ...SCOPE])
      .split('\n')
      .filter((f) => f && fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).isFile());
    const blobs = git(['hash-object', '--stdin-paths'], files.join('\n') + '\n').split('\n');
    files.forEach((f, i) => out.set(f, blobs[i]));
  } else
    for (const line of git(['ls-tree', '-r', rev, '--', ...SCOPE]).split('\n')) {
      const m = line.match(/^\d+ blob (\w+)\t(.+)$/);
      if (m) out.set(m[2], m[1]);
    }
  return out;
}

// A workspace: a folder with projects/ that cad builds in (examples/*, the template, each machine)
const isWorkspaceFile = (f) =>
  /^(examples\/[^/]+|packages\/create-rulecad\/template|packages\/create-rulecad\/machines\/[^/]+)\//.test(f);
const workspaceOf = (f) =>
  f.match(/^(examples\/[^/]+|packages\/create-rulecad\/template|packages\/create-rulecad\/machines\/[^/]+)\//)?.[1];
// What builds read of the kit: its packages' code and rules, not their tests (a test folder's helpers too), documents or
// the viewer's site
const isKit = (f) =>
  (f.startsWith('packages/') &&
    !isWorkspaceFile(f) &&
    !/(^|\/)test[^/]*\.mjs$|\.test\.mjs$|^packages\/[^/]+\/test\/|\.md$|\/docs\/|^packages\/viewer\/|^packages\/[^/]+\/drawings\//.test(
      f,
    )) ||
  f === 'package-lock.json';

// How a worker is told an assembly from an object: assembly:project/assembly
const ASSEMBLY = 'assembly:';
// What decides a measure's shape: a cached measure is kept under its key with this, so a measure added here is
// measured afresh, not compared with a cached one that lacks it (2: corners, centres, spreads, holes' ways, assemblies;
// 3: each commit built with its own lock's dependencies, where before 3 a commit compared with one whose lock differed
// was built with the other's, and kept so)
const MEASURES = 3;

/**
 * Every example object and assembly in a tree, each with the key of everything it is built from. An assembly's id is
 * workspace/project/assemblies/name, and its kind 'assembly'.
 * @param {Map<string, string>} tree
 * @returns {{ id: string, ws: string, project: string, name: string, key: string, kind: 'object' | 'assembly' }[]}
 */
export function objectsOf(tree) {
  const files = [...tree.keys()].sort();
  const part = (pick) => sha(files.filter(pick).map((f) => `${f} ${tree.get(f)}`));
  const kit = part(isKit);
  const out = [];
  for (const f of files) {
    const m = f.match(/^(.+)\/projects\/([^/]+)\/(objects|assemblies)\/([^/]+)\.json$/);
    if (!m || workspaceOf(f) !== m[1]) continue;
    const [, ws, project, folder, name] = m,
      kind = folder === 'assemblies' ? 'assembly' : 'object';
    if (kind === 'object' && !tree.has(f.replace(/\.json$/, '.js'))) continue;
    const home = `${ws}/`,
      own = `${ws}/projects/${project}/`;
    const key = sha([
      kit,
      part((x) => x.startsWith(home) && !x.startsWith(`${home}projects/`)),
      part((x) => x.startsWith(own)),
      name,
      ...(kind === 'assembly' ? [kind] : []),
    ]);
    const id = kind === 'assembly' ? `${ws}/${project}/assemblies/${name}` : `${ws}/${project}/${name}`;
    out.push({ id, ws, project, name, key, kind });
  }
  return out;
}
// The name a worker builds an object or an assembly by
const workerName = (o) => `${o.kind === 'assembly' ? ASSEMBLY : ''}${o.project}/${o.name}`;

// ---------- measuring a build (in a worker, one workspace at a time) ----------
const r4 = (x) => Math.round(x * 1e4) / 1e4 + 0; // (+ 0: no -0)
const r2 = (x) => Math.round(x * 100) / 100;
// The volume of a closed mesh and its first and second moments, summed over the signed tetrahedra each triangle makes
// with the origin (a mesh wound inwards gives each its sign flipped, which the ratios below take out)
function momentsOf(tris) {
  let V = 0;
  const first = [0, 0, 0],
    second = [0, 0, 0, 0, 0, 0]; // xx, yy, zz, xy, xz, yz
  const pairs = [
    [0, 0],
    [1, 1],
    [2, 2],
    [0, 1],
    [0, 2],
    [1, 2],
  ];
  for (const [a, b, c] of tris) {
    const v =
      (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
    V += v;
    const sum = [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]];
    for (let k = 0; k < 3; k++) first[k] += (v * sum[k]) / 4;
    // (over a tetrahedron with a corner at the origin: v/20 × (each corner's products summed, plus the sums' product))
    pairs.forEach(([i, j], k) => {
      second[k] += (v / 20) * (a[i] * a[j] + b[i] * b[j] + c[i] * c[j] + sum[i] * sum[j]);
    });
  }
  return { V, first, second, pairs };
}
// Where the volume lies: its centre (the centroid), and how it spreads about it (the second moments about the centre
// over the volume, mm²: xx, yy, zz, xy, xz, yz), so a part moved, or turned about its centre, measures differently
function centreOf({ V, first, second, pairs }) {
  if (!(Math.abs(V) > 1e-12)) return null;
  const centre = first.map((f) => f / V);
  const spread = pairs.map(([i, j], k) => r4(second[k] / V - centre[i] * centre[j]));
  return { centre: centre.map(r4), spread };
}
// The box round a mesh: its lowest corner and its size, or null for none
function boundsOf(tris) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const t of tris)
    for (const p of t)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], p[k]);
        hi[k] = Math.max(hi[k], p[k]);
      }
  if (lo[0] === Infinity) return null;
  return { at: lo.map(r4), size: hi.map((h, k) => r4(h - lo[k])) };
}
/**
 * One part's measures: its volume, its box's size and lowest corner (at), its centre and how its volume spreads
 * about it.
 * @param {number[][][]} tris
 */
export function partMeasure(tris) {
  const box = boundsOf(tris),
    moments = momentsOf(tris),
    mass = centreOf(moments);
  return {
    volume: r2(Math.abs(moments.V)),
    size: box?.size ?? null,
    ...(box ? { at: box.at } : {}),
    ...(mass || {}),
  };
}
// Where a part placed in an assembly sits and which way it faces: its box's lowest corner, its centre and its spread,
// as placed (a part turned about its centre keeps its centre, and often its box, but not its spread)
function placedMeasure(tris) {
  const box = boundsOf(tris),
    mass = centreOf(momentsOf(tris));
  return { ...(box ? { at: box.at } : {}), ...(mass || {}) };
}
// A build's own variables, as numbers
function valuesOf(b) {
  const values = {};
  for (const e of b.entries || []) {
    const v = b.values[e.name];
    if (typeof v === 'number' && Number.isFinite(v)) values[e.name] = r4(v);
  }
  return values;
}
// A v.fixings record's values as compared: numbers rounded, words (into: '-z') and true or false kept as they are
function fixingValues(values) {
  const kept = Object.entries(values)
    .filter(([, v]) => ['number', 'string', 'boolean'].includes(typeof v))
    .map(([k, v]) => [k, typeof v === 'number' ? r4(v) : v]);
  return Object.fromEntries(kept);
}
// Each record v.fixings drew, as one line
function fixingsOf(b) {
  const records = (b.fixings || []).filter((x) => x.values && typeof x.values === 'object');
  return records.map((x) => `${x.code}: ${JSON.stringify(fixingValues(x.values))}`).sort();
}
/**
 * What a build is measured by: its own variables' values, each part's volume, size, corner, centre and spread, and
 * each hole and seat v.fixings drew (its figures and the way it goes in).
 * @param {{ entries?: { name: string }[], values?: object, parts?: { name: string, triangles: number[][][] }[],
 *   fixings?: object[] }} b
 */
export function measure(b) {
  const values = valuesOf(b);
  const parts = Object.fromEntries((b.parts || []).map((p) => [p.name, partMeasure(p.triangles)]));
  const fixings = fixingsOf(b);
  return { values, parts, ...(fixings.length ? { fixings } : {}) };
}
/**
 * What an assembly is measured by: where each part it places sits and which way it faces (its box's lowest corner,
 * its centre and its spread), by the part's name in the assembly (lid.body, fasten-1-screw-2.body). What each object is like is its own row.
 * @param {{ parts?: { name: string, triangles: number[][][] }[] }} s a built assembly
 */
export function measureAssembly(s) {
  const parts = {};
  for (const p of s.parts || []) {
    let name = p.name;
    for (let k = 2; Object.hasOwn(parts, name); k++) name = `${p.name} (${k})`; // (a name placed twice: each copy measured)
    parts[name] = placedMeasure(p.triangles);
  }
  return { values: {}, parts };
}

// The memory, in MB, past which a worker stops after its build and a fresh one takes the rest of its list
const rssBudget = () => Number(process.env.DIMENSION_DIFF_RSS_MB || 2048);
/** The memory, in MB, past which one worker is stopped mid-build: DIMENSION_DIFF_LIMIT_MB, or half the machine's shared by the jobs. @param {number} [jobs] */
export const memoryLimit = (jobs = 1) =>
  Number(process.env.DIMENSION_DIFF_LIMIT_MB) || Math.floor(os.totalmem() / 1048576 / 2 / Math.max(1, jobs));
// the watchdog: a thread of the worker's own, so it reads the memory while a build (an optimisation, WASM) holds the main thread
// (it reads once before the worker builds anything, so a limit below a bare Node process stops it at once)
const WATCH = `const { workerData: { limit, out }, parentPort } = require('node:worker_threads'), fs = require('node:fs');
const look = () => { const rss = process.memoryUsage.rss(); if (rss > limit * 1048576) { fs.writeSync(out, JSON.stringify({ stopped: Math.round(rss / 1048576), limit }) + '\\n'); process.kill(process.pid, 'SIGKILL'); } };
look(); parentPort.postMessage('watching'); setInterval(look, 200);`;
// An object (project/object), or an assembly (assembly:project/assembly) in its default pose, built and measured
async function measureNamed(n, { build, locate, assembly }) {
  if (!n.startsWith(ASSEMBLY)) return measure(await build(locate(n)));
  const { buildAssembly } = await assembly();
  return measureAssembly(await buildAssembly(n.slice(ASSEMBLY.length), [], {}, { onePose: true }));
}
async function worker(dir, names) {
  const watch = new Worker(WATCH, { eval: true, workerData: { limit: memoryLimit(), out: 1 } });
  await new Promise((ok) => watch.once('message', ok));
  watch.unref();
  const { build, locate } = await import(pathToFileURL(path.join(dir, 'packages/cad/lib/design.mjs')).href);
  const assembly = () => import(pathToFileURL(path.join(dir, 'packages/cad/lib/assembly.mjs')).href);
  const log = console.log;
  console.log = console.error; // (a design's own logging stays off the results)
  for (const n of names) {
    let r;
    log(JSON.stringify({ begin: n })); // (so a run stopped while it builds knows what it was building, and since when)
    const t = performance.now();
    try {
      r = await measureNamed(n, { build, locate, assembly });
    } catch (e) {
      r = {
        error: String(e?.message || e)
          .split('\n')[0]
          .slice(0, 200),
      };
    }
    log(JSON.stringify({ n, r, ms: Math.round(performance.now() - t) }));
    if (process.memoryUsage().rss > rssBudget() * 1048576) {
      log(JSON.stringify({ restart: true }));
      process.exit(0);
    } // (the WASM memory a build grew is never given back)
  }
}

// ---------- a commit's files, built ----------
/**
 * The folder the copies of commits and the installed dependencies are kept in: DIMENSION_DIFF_TMP, or
 * rulecad-dimension-diff in the system's temporary folder.
 * @returns {string}
 */
export const tmpFolder = () => process.env.DIMENSION_DIFF_TMP || path.join(os.tmpdir(), 'rulecad-dimension-diff');
// The slow results cad keeps by what decides them (an optimisation's densities: the problem, topopt's solver, the FE's
// code with its threads backend and cad's own code that readies the problem, cad's densitiesKey; a lamina's stages:
// every module of flexures and of the FE and the stage's inputs), so the same in any commit
// that has the same of each: shared by every commit's copy, and kept between runs. cad reads and writes them only in a
// plain folder inside the workspace (a link out of it is refused: a cloned workspace's .cache/ must not reach elsewhere),
// so they are copied in before a workspace's builds (seedShared) and what the builds added is copied back (keepShared).
export const SHARED = ['densities', 'stages'];
// cad reads a kept result only where a key of the user's own vouches for it (packages/cad/lib/cache-file.mjs), so the
// shared results are vouched for by a key kept with them: <cache>/cache-key, beside slow/, which the workflows' cache
// keeps between runs with them (CAD_CACHE_KEY, when it is set, in its place). A run with no key yet makes one, and works
// out what it then finds in slow/ again, once.
let cacheKeyFile = null;
const workerKey = () => process.env.CAD_CACHE_KEY || cacheKeyFile || path.join(CACHE, 'cache-key');
const workspacesOf = (tree) => new Set([...tree.keys()].map(workspaceOf).filter(Boolean));
// (cp with force off: a file already there is left as it is, so a copy only ever adds what the other side lacks)
const addFiles = (from, to) => fs.cpSync(from, to, { recursive: true, force: false, errorOnExist: false });
// A link taken off (a junction on Windows is a folder to unlinkSync, which rmdirSync takes)
const unlink = (at) => {
  try {
    fs.unlinkSync(at);
  } catch {
    fs.rmdirSync(at);
  }
};
const seedShared = (dir, tree, slow) => {
  for (const ws of workspacesOf(tree))
    for (const kind of SHARED) {
      const at = path.join(dir, ws, '.cache', kind);
      const to = path.join(slow, kind);
      fs.mkdirSync(to, { recursive: true });
      // (a copy made before the folders were copied, when they were links, which cad no longer follows)
      if (isLink(at)) unlink(at);
      fs.mkdirSync(at, { recursive: true });
      addFiles(to, at);
    }
};
/**
 * What the builds in a commit's copy added to each workspace's slow results (SHARED), copied to the shared folder.
 * @param {string} dir the copy (materialise) @param {Map<string, string>} tree @param {string} slow the shared folder
 */
export function keepShared(dir, tree, slow) {
  for (const ws of workspacesOf(tree))
    for (const kind of SHARED) {
      const at = path.join(dir, ws, '.cache', kind);
      let st = null;
      try {
        st = fs.lstatSync(at);
      } catch {
        // (nothing built there)
      }
      if (st?.isDirectory()) {
        addFiles(at, path.join(slow, kind));
        replaceChanged(at, path.join(slow, kind));
      }
    }
}
// Each file of `from` that `to` holds at another size copied over it: a result made again in its place, because the one
// in `to` was not taken (made by an older cad, or under another key)
function replaceChanged(from, to) {
  for (const f of fs.readdirSync(from, { recursive: true }).map(String)) {
    const a = path.join(from, f),
      b = path.join(to, f);
    try {
      const sa = fs.lstatSync(a),
        sb = fs.lstatSync(b);
      if (sa.isFile() && sb.isFile() && sa.size !== sb.size) fs.copyFileSync(a, b);
    } catch {
      // (not in both: addFiles copied it, or it is gone)
    }
  }
}

// The entries of a folder, as paths ([] for none)
const entriesOf = (dir) => {
  try {
    return fs.readdirSync(dir).map((e) => path.join(dir, e));
  } catch {
    return [];
  }
};
const isLink = (at) => {
  try {
    return fs.lstatSync(at).isSymbolicLink();
  } catch {
    return false;
  }
};
// The links a copy holds (or an install of a lock: its own packages, as npm links them): node_modules/*,
// node_modules/@rulecad/* and packages/*/node_modules
// (never looking through a link: a folder that is itself a link is the one link, and what it leads to is not read)
function linksIn(dir) {
  const inside = (at) => (isLink(at) ? [] : entriesOf(at));
  const nm = path.join(dir, 'node_modules');
  if (isLink(nm)) return [nm];
  const places = [
    ...inside(nm),
    ...inside(path.join(nm, '@rulecad')),
    ...inside(path.join(dir, 'packages'))
      .filter((p) => !isLink(p))
      .map((p) => path.join(p, 'node_modules')),
  ];
  return places.filter(isLink);
}
// Whether every link in a copy still leads somewhere (the checkout or the install it links to can have been removed)
const linksHold = (dir) => linksIn(dir).every((at) => fs.existsSync(at));
/**
 * Removes a copy of a commit, or an install of a lock, without following its links: each is taken off first, so what
 * it leads to (a checkout's node_modules) is left as it is.
 * @param {string} dir
 */
export function removeCopy(dir) {
  for (const at of linksIn(dir)) unlink(at);
  fs.rmSync(dir, { recursive: true, force: true });
}
// Marks a copy or an install as used now, so the clean-up at a run's start (cleanCopies) leaves it
const touch = (file) => {
  const now = new Date();
  fs.utimesSync(file, now, now);
};
const DAY = 24 * 3600 * 1000;
// What this script keeps in its temporary folder: copies (16 hex digits), installs (deps-, and one being made)
const OURS = /^([0-9a-f]{16}|deps-[0-9a-f]{16}(\.\d+)?)$/;
const mtimeOf = (at) => {
  try {
    return fs.statSync(at).mtimeMs;
  } catch {
    return null;
  }
};
/**
 * Removes the copies of commits and the installs of locks in the temporary folder (tmpFolder) not made or used for a
 * while: a day by default, every one with olderThan 0. Nothing else in the folder is touched.
 * @param {{ olderThan?: number, now?: number }} [o] olderThan: in ms
 * @returns {string[]} the folders removed
 */
export function cleanCopies({ olderThan = DAY, now = Date.now() } = {}) {
  const removed = [];
  for (const dir of entriesOf(tmpFolder())) {
    if (!OURS.test(path.basename(dir))) continue;
    const when = mtimeOf(path.join(dir, '.complete')) ?? mtimeOf(dir);
    if (when == null || now - when < olderThan) continue;
    removeCopy(dir);
    removed.push(dir);
  }
  return removed;
}

// ---------- the dependencies a commit is built with ----------
// The hash git gives this checkout's own package-lock.json: the lock its node_modules were installed from (null: none)
const installedLock = () => (fs.existsSync(path.join(ROOT, LOCK)) ? git(['hash-object', '--', LOCK]).trim() : null);
// A commit's file, as text: from the working tree for ".", else from git by its hash
const fileOf = (rev, tree, f) =>
  rev === '.' ? fs.readFileSync(path.join(ROOT, f), 'utf8') : git(['cat-file', 'blob', tree.get(f)]);
// What npm ci reads: the root's package.json and lock, and each package's package.json (the workspaces)
const manifestsOf = (tree) =>
  [...tree.keys()].filter((f) => f === 'package.json' || f === LOCK || /^packages\/[^/]+\/package\.json$/.test(f));
// A failure's message in one line: npm's own error line when it gave one
const firstLine = (e) => {
  const lines = String(e?.stderr || e?.message || e)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return (lines.find((l) => /error/i.test(l)) ?? lines[0] ?? 'no message').slice(0, 200);
};
/**
 * A commit's package-lock.json installed by npm ci, once, into a folder of its own in the temporary folder (tmpFolder),
 * kept by the lock's hash: only what the packages need to run (no development tools), and no install scripts. Made
 * in a folder of its own first and then renamed, so two runs that install the same lock at once never meet.
 * @param {string} rev @param {Map<string, string>} tree @returns {string} the folder, holding node_modules
 */
export function installLock(rev, tree) {
  const dir = path.join(tmpFolder(), `deps-${tree.get(LOCK).slice(0, 16)}`);
  const done = path.join(dir, '.complete');
  if (fs.existsSync(done) && linksHold(dir)) {
    touch(done);
    return dir;
  }
  removeCopy(dir);
  const making = `${dir}.${process.pid}`;
  removeCopy(making);
  for (const f of manifestsOf(tree)) {
    fs.mkdirSync(path.dirname(path.join(making, f)), { recursive: true });
    fs.writeFileSync(path.join(making, f), fileOf(rev, tree, f));
  }
  try {
    execFileSync('npm', ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], {
      cwd: making,
      stdio: ['ignore', 'ignore', 'pipe'],
      encoding: 'utf8',
      maxBuffer: 1 << 26,
      shell: process.platform === 'win32', // (npm is npm.cmd there, which only a shell starts)
    });
    fs.writeFileSync(path.join(making, '.complete'), rev);
    fs.renameSync(making, dir);
  } catch (e) {
    removeCopy(making);
    if (fs.existsSync(done)) return dir; // (another run installed it meanwhile)
    throw e;
  }
  return dir;
}
/**
 * The dependencies a commit's copy is built with: this checkout's when the commit's package-lock.json is the one
 * installed here (or it has none), else its own lock installed by npm ci (installLock). When that install fails, or
 * DIMENSION_DIFF_SAME_DEPS=1 asks for it to be skipped, this checkout's, with why.
 * @param {string} rev @param {Map<string, string>} tree
 * @param {{ install?: (rev: string, tree: Map<string, string>) => string, installed?: string | null }} [o]
 *   install: how a lock is installed, and installed: the lock this checkout has (a test gives its own)
 * @returns {{ root: string, own: boolean, why?: string }} root: the folder whose node_modules the copy links to; own:
 *   whether they are the ones the commit's lock names
 */
export function dependenciesFor(rev, tree, { install = installLock, installed = installedLock() } = {}) {
  const lock = tree.get(LOCK);
  if (!lock || lock === installed) return { root: ROOT, own: true };
  if (process.env.DIMENSION_DIFF_SAME_DEPS === '1')
    return { root: ROOT, own: false, why: 'DIMENSION_DIFF_SAME_DEPS=1 asked for this checkout’s' };
  try {
    return { root: install(rev, tree), own: true };
  } catch (e) {
    return { root: ROOT, own: false, why: `installing its own with npm ci failed: ${firstLine(e)}` };
  }
}

// A commit's files copied into a folder: from the working tree for ".", else from git (git archive, never a worktree)
function copyFiles(rev, tree, dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (rev === '.') {
    for (const f of tree.keys()) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    }
    return;
  }
  const scope = SCOPE.filter((s) => [...tree.keys()].some((f) => f === s || f.startsWith(`${s}/`)));
  const archive = execFileSync('git', ['archive', '--format=tar', rev, '--', ...scope], {
    cwd: ROOT,
    maxBuffer: 1 << 30,
  });
  execFileSync('tar', ['-x', '-f', '-', '-C', dir], { input: archive, maxBuffer: 1 << 30 });
}
// A link made, unless something is there already
const link = (to, at) => {
  if (!fs.existsSync(at)) fs.symlinkSync(to, at, 'junction');
};
// A copy's node_modules: each dependency installed in `root` linked in (npm's own files and the @rulecad packages
// left out), the copy's own packages as @rulecad/*, and each package's own copy of a dependency, as npm placed it
function linkDependencies(dir, root) {
  const nm = path.join(dir, 'node_modules');
  fs.mkdirSync(path.join(nm, '@rulecad'), { recursive: true });
  for (const e of fs.readdirSync(path.join(root, 'node_modules')))
    if (!['@rulecad', '.bin', '.package-lock.json'].includes(e))
      link(path.join(root, 'node_modules', e), path.join(nm, e));
  for (const p of fs.readdirSync(path.join(dir, 'packages'))) {
    const pj = path.join(dir, 'packages', p, 'package.json');
    if (fs.existsSync(pj)) {
      const name = JSON.parse(fs.readFileSync(pj, 'utf8')).name;
      link(path.join(dir, 'packages', p), path.join(nm, name));
    }
    const own = path.join(root, 'packages', p, 'node_modules');
    if (fs.existsSync(own)) link(own, path.join(dir, 'packages', p, 'node_modules'));
  }
}
/**
 * A copy of a tree's files, linked to a set of dependencies (dependenciesFor; this checkout's by default), the tree's
 * own packages as @rulecad/*, and each workspace's slow results (SHARED) copied in from one folder. A copy is known by
 * the tree and the dependencies' folder, so two checkouts never share one; a copy whose links lead nowhere (the
 * checkout or the install it linked to has gone) is made again.
 * @param {string} rev @param {Map<string, string>} tree @param {string} slow the shared folder
 * @param {{ root: string }} [deps] @returns {string} the copy
 */
export function materialise(rev, tree, slow, deps = { root: ROOT }) {
  const dir = path.join(tmpFolder(), sha([[...tree].sort(), deps.root]).slice(0, 16));
  const done = path.join(dir, '.complete');
  if (fs.existsSync(done)) {
    if (linksHold(dir)) {
      touch(done);
      seedShared(dir, tree, slow);
      return dir;
    }
    removeCopy(dir);
  }
  copyFiles(rev, tree, dir);
  linkDependencies(dir, deps.root);
  seedShared(dir, tree, slow);
  fs.writeFileSync(done, rev);
  return dir;
}

// ---------- the workers ----------
// The workers running now, so a run that is stopped stops them too
const live = new Set();
/** Stops every worker running now (a run that is itself being stopped). */
export const stopWorkers = () => {
  for (const p of live) p.kill('SIGKILL');
};
// A worker started on a commit's copy, in a workspace, to build `names` in turn (its results on stdout, a line each)
function spawnWorker(dir, ws, names, limit) {
  // (resolve, not join: a workspace on another drive, as a temporary folder is on Windows, is an absolute path)
  const home = path.resolve(dir, ws);
  const env = {
    ...process.env,
    DIMENSION_DIFF_LIMIT_MB: String(limit),
    CAD_WORKSPACE: home,
    CAD_TRUST: '1',
    CAD_TRUSTED: path.join(dir, '.trusted.json'),
    CAD_CACHE_KEY: workerKey(),
  };
  const p = spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker', dir, ...names], {
    cwd: home,
    env,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  live.add(p);
  return p;
}
// Each message a worker sends, one JSON line each, told to `on` as it comes (a line that isn't one, something else the
// run printed, is skipped)
function onMessages(stream, on) {
  let buf = '';
  stream.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      try {
        on(JSON.parse(line));
      } catch {
        // (not a message: skipped)
      }
    }
  });
}
// One worker building its list in turn: each result put in `out` and told to `each`. Resolves true when it stopped
// for its memory (after a build: { restart }; or mid-build, by its watchdog: { stopped }), so a fresh worker takes the
// rest of the list; else false, and any object it never reached is not measured
function oneWorker({ dir, ws, left, out, each, limit, began }) {
  return new Promise((resolve) => {
    const p = spawnWorker(dir, ws, left, limit);
    let again = false;
    let since = Date.now(); // (when the build under way began, or the worker if none has said yet)
    // a worker stopped for its memory: the object it was building (the first of its list not yet measured) is not
    // measured, and a fresh worker takes the rest
    const stopped = (m) => {
      const n = left.find((x) => !out.has(x));
      if (n) {
        const r = {
          error: `not measured: its build passed ${m.limit} MB (it held ${m.stopped} MB when stopped; DIMENSION_DIFF_LIMIT_MB)`,
          memory: m.limit,
        };
        out.set(n, r);
        each(n, r, Date.now() - since);
      }
      again = true;
    };
    onMessages(p.stdout, (m) => {
      if (m.restart) again = true;
      else if (m.stopped) stopped(m);
      else if (m.begin) {
        since = Date.now();
        began(m.begin);
      } else {
        out.set(m.n, m.r);
        each(m.n, m.r, m.ms);
      }
    });
    p.on('close', (code) => {
      live.delete(p);
      if (!again) for (const n of left) if (!out.has(n)) out.set(n, { error: `the build stopped (exit ${code})` });
      resolve(again);
    });
  });
}
/**
 * Builds a workspace's objects in workers: one, and a fresh one for the rest whenever a worker stops for its memory.
 * @param {string} dir a commit's copy @param {string} ws @param {string[]} names project/object
 * @param {(n: string, r: object, ms?: number) => void} [each] each result as it comes, with how long its build took
 * @param {number} [limit] MB past which a worker is stopped mid-build
 * @param {(n: string) => void} [began] each object as its build starts
 * @returns {Promise<Map<string, object> & { workers: number }>}
 */
export async function run(dir, ws, names, each = () => {}, limit = memoryLimit(), began = () => {}) {
  const out = new Map();
  let workers = 0;
  for (let left = names; left.length;) {
    workers++;
    const restart = await oneWorker({ dir, ws, left, out, each, limit, began });
    left = restart ? left.filter((n) => !out.has(n)) : [];
  }
  return Object.assign(out, { workers });
}

// Where the measures are kept between runs
export const CACHE = path.join(ROOT, '.cache', 'dimension-diff');
// How long each object took when it was last built, in ms, by its name (not its key: a change to the kit gives every
// object a new key, and it still takes about as long), so the cheap ones are built first
const TIMES = 'times.json';
/**
 * How long each object took when it was last built (ms, by name), as kept in the cache folder; {} for none.
 * @param {string} [cache] @returns {Record<string, number>}
 */
export function readTimes(cache = CACHE) {
  try {
    const t = JSON.parse(fs.readFileSync(path.join(cache, TIMES), 'utf8'));
    return t && typeof t === 'object' && !Array.isArray(t) ? t : {};
  } catch {
    return {};
  }
}
// The objects being built now, each with when its build began and where its time is kept: a run stopped while they
// build (keepTimesSoFar) keeps how long they had taken, so the next run counts them slow, not unknown (and so quick),
// and does not stop on the same object again
const building = new Map();
/**
 * Keeps, for each object being built now, how long it has taken so far (when that is longer than the time kept for
 * it): a run that is being stopped calls this, so an object that never finishes in time is built later next run.
 */
export function keepTimesSoFar() {
  const byCache = new Map();
  for (const [id, { since, cache }] of building) {
    const times = byCache.get(cache) ?? readTimes(cache);
    byCache.set(cache, times);
    times[id] = Math.max(Number.isFinite(times[id]) ? times[id] : 0, Date.now() - since);
  }
  for (const [cache, times] of byCache) writeWhole(path.join(cache, TIMES), JSON.stringify(times));
}
// A file written whole: to a new file beside it, then renamed over it, so a reader (or a run stopped mid-write) never
// finds part of one
const writeWhole = (file, text) => {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
};
// How costly an object is to build, coarsely (unknown counts as quick), so that the order keeps a workspace's objects
// together within each band, rather than switching workspace (and so starting a fresh worker) at every step
const band = (ms) => (!(ms >= 10000) ? 0 : ms < 60000 ? 1 : ms < 300000 ? 2 : 3);
/**
 * Objects in the order to build them: cheapest band first (by the times kept), then by workspace, then quickest first.
 * @template {{ id: string, ws: string }} T @param {T[]} list @param {Record<string, number>} times @returns {T[]}
 */
export function cheapestFirst(list, times) {
  const t = (o) => (Number.isFinite(times[o.id]) ? times[o.id] : 0);
  return [...list].sort((x, y) => band(t(x)) - band(t(y)) || (x.ws < y.ws ? -1 : x.ws > y.ws ? 1 : 0) || t(x) - t(y));
}
// The list cut into runs of one workspace each (the workspace is where cad looks for rules), at most `most` objects
// long, in order: what one worker builds
const runsOf = (list, most) => {
  const out = [];
  for (const o of list) {
    const last = out.at(-1);
    if (last && last.ws === o.ws && last.list.length < most) last.list.push(o);
    else out.push({ ws: o.ws, list: [o] });
  }
  return out;
};

// The runs of a queue built by `jobs` workers at once, each run's objects in one worker (and a fresh one when it
// stops for its memory); what the builds added to the slow results is copied back after each run
async function buildQueue(queue, { dir, tree, slow, jobs, limit, keep, begin, measures }) {
  const next = async () => {
    for (let q = queue.shift(); q; q = queue.shift()) {
      const at = new Map(q.list.map((o) => [workerName(o), o]));
      const got = await run(
        dir,
        q.ws,
        [...at.keys()],
        (k, r, ms) => keep(at.get(k), r, ms),
        limit,
        (k) => begin(at.get(k)),
      );
      for (const [k, o] of at) if (!measures.has(o.id)) keep(o, got.get(k));
      keepShared(dir, tree, slow);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, jobs) }, next));
}
// Each failure built again once, alone in its workspace: workers sharing a workspace can meet as cad copies a kit rule
// set into its rules/ (one reads the file while the other writes it); a real failure fails again (one stopped for its
// memory would only be stopped again). Returns how many were built again.
async function buildAgain(due, { dir, keep, begin, measures }) {
  const again = due.filter((o) => measures.get(o.id)?.error && !measures.get(o.id).memory);
  const byWorkspace = [...again].sort((x, y) => (x.ws < y.ws ? -1 : x.ws > y.ws ? 1 : 0));
  for (const { ws, list } of runsOf(byWorkspace, Infinity)) {
    const at = new Map(list.map((o) => [workerName(o), o]));
    const got = await run(
      dir,
      ws,
      [...at.keys()],
      (k, r, ms) => keep(at.get(k), r, ms),
      undefined,
      (k) => begin(at.get(k)),
    );
    for (const [k, o] of at) if (got.get(k)?.error) keep(o, got.get(k));
  }
  return again.length;
}
// A kept measure read back, or null (a kept file that does not read, as a run stopped mid-write could once leave, is
// built again)
const readKept = (file) => {
  try {
    const r = JSON.parse(fs.readFileSync(file, 'utf8'));
    return r && typeof r === 'object' ? r : null;
  } catch {
    return null;
  }
};

/**
 * Each object's measures at a commit: from the cache by its key, else built, cheapest first, with the dependencies
 * its own package-lock.json names (dependenciesFor). A measure is kept only when it was built with those.
 * @param {string} rev
 * @param {{ only?: string, jobs?: number, cache?: string, say?: (s: string) => void, skip?: Set<string>,
 *   ids?: Set<string>, each?: (o: ReturnType<typeof objectsOf>[number], r: object) => void,
 *   began?: (o: ReturnType<typeof objectsOf>[number]) => void,
 *   usedDeps?: (d: ReturnType<typeof dependenciesFor>) => void }} [o]
 *   skip: keys not to build (made from the same files on the other side: the same by construction); ids: only these
 *   objects (by name), when given; each: told every measure as it is known (read back or built); began: told each
 *   object as its build starts; usedDeps: told the dependencies the builds use, when anything is built
 * @returns {Promise<{ objects: ReturnType<typeof objectsOf>, measures: Map<string, object>, built: number }>}
 */
export async function measuresAt(
  rev,
  {
    only,
    jobs = 4,
    cache = CACHE,
    say = () => {},
    skip = new Set(),
    ids,
    each = () => {},
    began = () => {},
    usedDeps = () => {},
  } = {},
) {
  const tree = treeOf(rev);
  const objects = objectsOf(tree).filter((o) => (!only || o.id.includes(only)) && (!ids || ids.has(o.id)));
  const measures = new Map();
  fs.mkdirSync(cache, { recursive: true });
  const kept = (o) => path.join(cache, `${o.key}.${MEASURES}.json`);
  const limit = memoryLimit(jobs);
  // (an object stopped for its memory is kept too: built again only with more memory than it was stopped at)
  for (const o of objects) {
    const r = readKept(kept(o));
    if (r && !(r.memory < limit)) {
      measures.set(o.id, r);
      each(o, r);
    }
  }
  const times = readTimes(cache);
  const due = cheapestFirst(
    objects.filter((o) => !measures.has(o.id) && !skip.has(o.key)),
    times,
  );
  if (!due.length) return { objects, measures, built: 0 };
  say(`building ${due.length} of ${objects.length} objects at ${rev}`);
  const deps = dependenciesFor(rev, tree);
  usedDeps(deps);
  if (!deps.own) say(`  with this checkout's dependencies, not ${rev}'s own: ${deps.why}`);
  const slow = path.join(cache, 'slow');
  cacheKeyFile = path.join(cache, 'cache-key');
  const dir = materialise(rev, tree, slow, deps);
  // (each kept as it comes, so a run that is stopped keeps what it built)
  let count = 0;
  let t = Date.now();
  const begin = (o) => {
    building.set(o.id, { since: Date.now(), cache });
    began(o);
  };
  const keep = (o, r, ms) => {
    building.delete(o.id);
    measures.set(o.id, r);
    // (a measure made with other dependencies than the commit's own is not kept: a later run may build it with its own)
    if ((!r.error || r.memory) && deps.own) writeWhole(kept(o), JSON.stringify(r));
    if (Number.isFinite(ms)) {
      times[o.id] = ms;
      writeWhole(path.join(cache, TIMES), JSON.stringify(times));
    }
    each(o, r);
    count++;
    if (Date.now() - t > 30000 || count === due.length) {
      t = Date.now();
      say(`  ${count} of ${due.length} built at ${rev}`);
    }
  };
  // a few workers, each building a run of one workspace's objects; the runs in order, cheapest first
  const queue = runsOf(due, jobs > 1 ? 8 : 32);
  await buildQueue(queue, { dir, tree, slow, jobs, limit, keep, begin, measures });
  count -= due.filter((o) => measures.get(o.id)?.error && !measures.get(o.id).memory).length;
  await buildAgain(due, { dir, keep, begin, measures });
  return { objects, measures, built: due.length };
}

const same = (a, b) =>
  a === b ||
  (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)));
const shown = (x) =>
  x == null ? '(none)' : Array.isArray(x) ? x.join(' × ') : typeof x === 'object' ? JSON.stringify(x) : String(x);
// Two lists of figures alike, each within `floor` (a hundredth of a mm³ for a volume, a thousandth of a mm for a
// place: what rounding the same solid built twice can leave), or within same()
const alikeWithin = (floor) => (a, b) => {
  if (a == null || b == null) return a == null && b == null;
  const xs = [a].flat(),
    ys = [b].flat();
  return xs.length === ys.length && xs.every((x, k) => same(x, ys[k]) || Math.abs(x - ys[k]) <= floor);
};
// A part's measures, each with its row's label and how close is the same; a measure neither side has is no row
const PART_MEASURES = [
  ['volume', 'volume (mm³)', alikeWithin(0.01)],
  ['size', 'size (mm)', (a, b) => !(a || []).some((s, k) => !same(s, b?.[k]))],
  ['at', 'moved (mm)', alikeWithin(1e-3)],
  ['centre', 'centre (mm)', alikeWithin(1e-3)],
  ['spread', 'spread (mm²)', alikeWithin(1e-2)],
];
// The rows for one part: drawn on one side only, or each measure that differs
function partRows(name, px, py, add) {
  if (!px || !py) {
    add(`part ${name}`, px ? 'drawn' : '(none)', py ? 'drawn' : '(none)');
    return;
  }
  for (const [k, label, alike] of PART_MEASURES) {
    if (px[k] === undefined && py[k] === undefined) continue;
    if (!alike(px[k], py[k])) add(`part ${name} ${label}`, px[k], py[k]);
  }
}
// Every name in either of two records, in order
const namesOf = (x, y) => [...new Set([...Object.keys(x || {}), ...Object.keys(y || {})])].sort();
// The rows for one object built on both sides: each variable, each part and each v.fixings line that differs
function measureRows(x, y, add) {
  for (const n of namesOf(x.values, y.values)) if (!same(x.values[n], y.values[n])) add(n, x.values[n], y.values[n]);
  for (const p of namesOf(x.parts, y.parts)) partRows(p, x.parts[p], y.parts[p], add);
  const fx = x.fixings || [],
    fy = y.fixings || [];
  for (const f of fx.filter((l) => !fy.includes(l))) add('v.fixings drew', f, '(no longer)');
  for (const f of fy.filter((l) => !fx.includes(l))) add('v.fixings drew', '(none)', f);
}
// The rows for one object: missing on a side, a build that fails, or its measures
function objectRows(x, y, add) {
  if (!x || !y) {
    add('the object', x ? 'built' : '(none)', y ? 'built' : '(none)');
    return;
  }
  if (x.error || y.error) {
    if (x.error !== y.error)
      add('the build', x.error ? `fails: ${x.error}` : 'builds', y.error ? `fails: ${y.error}` : 'builds');
    return;
  }
  measureRows(x, y, add);
}
// Why an object whose build fails the same way at both commits is not compared (its message follows)
const FAILS = 'its build fails the same way at both commits: ';
// Why an object built at both commits is not compared, or null: its build fails, the same way, at both
const failsAtBoth = (x, y) => (x?.error && x.error === y?.error ? `${FAILS}${x.error}` : null);
// Why an object is not compared, or null: stopped for its memory at a commit (not measured there), or failing alike
const notComparable = (x, y) => [x, y].find((r) => r?.memory)?.error ?? failsAtBoth(x, y);
/**
 * Every measure that differs between two sets of measures, object by object. An object stopped for its memory at a
 * commit, or whose build fails the same way at both, is not compared: it is listed in `notCompared` with why, not
 * counted as alike.
 * @param {{ objects: { id: string, key: string }[], measures: Map<string, object> }} a @param {typeof a} b
 * @returns {{ rows: { object: string, what: string, from: string, to: string }[], same: number, unchanged: number,
 *   notCompared: { id: string, why: string }[] }}
 *   unchanged: objects built from the same files at both (not compared, the same by construction)
 */
export function compare(a, b) {
  const rows = [];
  const notCompared = [];
  const keyA = new Map(a.objects.map((o) => [o.id, o.key]));
  const keyB = new Map(b.objects.map((o) => [o.id, o.key]));
  let unchanged = 0;
  let alike = 0;
  for (const id of [...new Set([...keyA.keys(), ...keyB.keys()])].sort()) {
    if (keyA.get(id) && keyA.get(id) === keyB.get(id)) {
      unchanged++;
      continue;
    }
    const why = notComparable(a.measures.get(id), b.measures.get(id));
    if (why) {
      notCompared.push({ id, why });
      continue;
    }
    const before = rows.length;
    const add = (what, from, to) => rows.push({ object: id, what, from: shown(from), to: shown(to) });
    objectRows(a.measures.get(id), b.measures.get(id), add);
    if (rows.length === before) alike++;
  }
  return { rows, same: alike, unchanged, notCompared };
}

// ---------- a run: the commit under test first, cheapest first, each object compared as soon as both sides are known ----------
// How long an object may have taken when it was last built (ms) and still be in the first round
const QUICK = 60000;
// Why an object left out with --skip is not measured
const SKIPPED = 'left out of this run (--skip)';
const keysOf = (list) => new Map(list.map((o) => [o.id, o.key]));
// Why an object is not measured at a commit that has it, by where the run stands
const NOT_YET = {
  running: 'not measured yet',
  stopped: 'the run was stopped first',
  finished: 'not measured',
};
// Why an object is not compared (yet), or null when it is: made from the same files at both, or measured at each
// commit that has it, neither stopped for its memory, its build not failing the same way at both
function whyNot(id, { keyA, keyB, measured, skipped, state }) {
  const ka = keyA.get(id);
  const kb = keyB.get(id);
  if (ka && ka === kb) return null;
  if (skipped.has(id)) return SKIPPED;
  const x = measured.from.get(id);
  const y = measured.to.get(id);
  const stopped = [x, y].find((r) => r?.memory);
  if (stopped) return stopped.error;
  if ((ka && !x) || (kb && !y)) return NOT_YET[state];
  return failsAtBoth(x, y);
}
// Whether an object not compared makes the run unfinished: one left out with --skip does not, nor one whose build fails
// the same way at both commits (the run measured it: there is nothing to compare)
const unfinishedBy = (x) => x.why !== SKIPPED && !x.why.startsWith(FAILS);
/**
 * Where a run stands: how many of how many objects are compared, the rows that differ among those, and each object not
 * compared with why. An object is compared when it is made from the same files at both commits, or measured at each
 * and not failing the same way at both. The counts add up: unchanged + same + differ = compared, and compared plus
 * those not compared (notMeasured) = total.
 * @param {{ from: string, to: string, objects: { from: { id: string, key: string }[], to: { id: string, key: string }[] },
 *   measured: { from: Map<string, object>, to: Map<string, object> }, skipped?: Set<string>,
 *   state?: 'running' | 'finished' | 'stopped', built?: number, seconds?: number, dependencies?: string | null }} s
 *   dependencies: what the summary says of the dependencies each commit was built with (null: nothing to say)
 */
export function tally({
  from,
  to,
  objects,
  measured,
  skipped = new Set(),
  state = 'finished',
  built = 0,
  seconds = 0,
  dependencies = null,
}) {
  const keyA = keysOf(objects.from);
  const keyB = keysOf(objects.to);
  const ids = [...new Set([...keyA.keys(), ...keyB.keys()])].sort();
  const done = new Set();
  const notMeasured = [];
  for (const id of ids) {
    const why = whyNot(id, { keyA, keyB, measured, skipped, state });
    if (why) notMeasured.push({ id, why });
    else done.add(id);
  }
  const pick = (list) => list.filter((o) => done.has(o.id));
  const {
    rows,
    same: alike,
    unchanged,
  } = compare(
    { objects: pick(objects.from), measures: measured.from },
    { objects: pick(objects.to), measures: measured.to },
  );
  return {
    from,
    to,
    state,
    total: ids.length,
    compared: done.size,
    unchanged,
    same: alike,
    differ: new Set(rows.map((r) => r.object)).size,
    rows,
    notMeasured,
    // (not measured for want of time or memory: what makes a run unfinished)
    unfinished: notMeasured.filter(unfinishedBy).length,
    dependencies,
    built,
    seconds,
  };
}
// How the objects divide: every one is made from the same files at both, built again alike, differs, or is not compared
const counts = (t) =>
  `${t.unchanged} made from the same files at both, ${t.same} built again alike, ${t.differ} differ, ${t.notMeasured.length} not compared`;
const STATE = {
  running: ' so far (the run had not finished when this was written)',
  stopped: ' (the run was stopped before it finished)',
  finished: '',
};
/**
 * A run's summary as Markdown: first how many of how many objects were compared, then the rows that differ, then the
 * objects not compared, each with why (a row missing for one of those says nothing about it). The second line's
 * counts add up to the first line's total; a line on the dependencies follows when the commits' locks differ.
 * @param {ReturnType<typeof tally>} t @returns {string}
 */
export function markdown(t) {
  const took = `${t.state === 'finished' ? `${t.built} built, ` : ''}${t.seconds.toFixed(1)} s`;
  return [
    `Dimension diff, ${t.from} to ${t.to}: ${t.compared} of ${t.total} objects compared${STATE[t.state]}.`,
    '',
    `${counts(t)} (${took}).`,
    ...(t.dependencies ? ['', t.dependencies] : []),
    '',
    ...(t.rows.length
      ? [
          '| Object | What | From | To |',
          '|---|---|---|---|',
          ...t.rows.map((r) => `| ${r.object} | ${r.what} | ${r.from} | ${r.to} |`),
        ]
      : [t.compared ? 'Nothing compared differs.' : 'Nothing compared.']),
    ...(t.notMeasured.length
      ? [
          '',
          `Not compared (${t.notMeasured.length}): the table says nothing of these.`,
          '',
          ...t.notMeasured.map((x) => `- ${x.id}: ${x.why}`),
        ]
      : []),
  ].join('\n');
}
// A run's summary as the --status file holds it: the counts, without the rows
const statusOf = (t) => ({
  from: t.from,
  to: t.to,
  state: t.state,
  compared: t.compared,
  total: t.total,
  differ: t.differ,
  rows: t.rows.length,
  notMeasured: t.notMeasured.length,
  unfinished: t.unfinished,
});

// The hash of a commit's package-lock.json, or null (none, or no such commit)
const lockOf = (rev) => {
  if (rev === '.') return installedLock();
  try {
    return git(['rev-parse', '--verify', '--quiet', `${rev}:${LOCK}`]).trim() || null;
  } catch {
    return null;
  }
};
/**
 * What a run's summary says of the dependencies the two commits were built with: nothing when both name the same
 * package-lock.json; else that each was built with its own, or which was not, and why (a commit whose measures were
 * all read back had them built with its own: no other is kept).
 * @param {{ from: string, to: string, locks: { from: string | null, to: string | null },
 *   used: { from?: { own: boolean, why?: string } | null, to?: { own: boolean, why?: string } | null } }} o
 * @returns {string | null}
 */
export function dependenciesNote({ from, to, locks, used }) {
  if (locks.from === locks.to) return null;
  const others = [
    ['from', from],
    ['to', to],
  ].filter(([side]) => used[side] && !used[side].own);
  if (!others.length)
    return 'Dependencies: package-lock.json differs between the commits, and each was built with the dependencies its own lock names.';
  const which = others.map(([side, rev]) => `${rev} was built with this checkout's, not its own (${used[side].why})`);
  return `Dependencies: package-lock.json differs between the commits, but ${which.join('; ')}: a change in a dependency does not show in this table.`;
}

/**
 * Starts a run: the commit under test (to) measured first, then the one it is compared with (from), the quick objects
 * of both (by the times kept) before the slow ones of both. The summary (out, Markdown; status, JSON) is written
 * afresh each time an object is measured, so a run stopped at any point leaves what it compared; stop() marks it
 * stopped and writes it once more.
 * @param {string} from @param {string} to
 * @param {{ only?: string, skip?: string[], jobs?: number, cache?: string, say?: (s: string) => void, out?: string,
 *   status?: string, objectsAt?: (rev: string) => { id: string, key: string, ws: string }[],
 *   measureAt?: typeof measuresAt, quick?: number, lockAt?: (rev: string) => string | null }} [o]
 *   objectsAt, measureAt and lockAt: how a commit's objects are listed and measured, and its lock known (a test gives
 *   its own)
 * @returns {{ finished: Promise<ReturnType<typeof tally>>, stop: () => ReturnType<typeof tally> }}
 */
export function startDiff(
  from,
  to,
  {
    only,
    skip = [],
    jobs = 4,
    cache = CACHE,
    say = () => {},
    out,
    status,
    objectsAt = (rev) => objectsOf(treeOf(rev)),
    measureAt = measuresAt,
    quick = QUICK,
    lockAt = lockOf,
  } = {},
) {
  const t0 = Date.now();
  const pick = (list) => list.filter((o) => !only || o.id.includes(only));
  const objects = { from: pick(objectsAt(from)), to: pick(objectsAt(to)) };
  const keyA = keysOf(objects.from);
  const keyB = keysOf(objects.to);
  const unchanged = (id) => keyA.get(id) && keyA.get(id) === keyB.get(id);
  const ids = [...new Set([...keyA.keys(), ...keyB.keys()])].filter((id) => !unchanged(id));
  const skipped = new Set(ids.filter((id) => skip.some((x) => x && id.includes(x))));
  const measured = { from: new Map(), to: new Map() };
  const locks = { from: lockAt(from), to: lockAt(to) };
  const used = { from: null, to: null };
  // the same files at both: the same by construction, never built (by key: what is built from them)
  const keysThere = new Set(keyB.values());
  const both = new Set(objects.from.map((o) => o.key).filter((k) => keysThere.has(k)));
  let state = 'running';
  let built = 0;
  const now = () =>
    tally({
      from,
      to,
      objects,
      measured,
      skipped,
      state,
      built,
      seconds: (Date.now() - t0) / 1000,
      dependencies: dependenciesNote({ from, to, locks, used }),
    });
  const write = () => {
    const t = now();
    if (out) writeWhole(out, markdown(t) + '\n');
    if (status) writeWhole(status, JSON.stringify(statusOf(t)) + '\n');
    return t;
  };
  const times = readTimes(cache);
  const due = ids.filter((id) => !skipped.has(id));
  const rounds = [
    new Set(due.filter((id) => !(times[id] >= quick))),
    new Set(due.filter((id) => times[id] >= quick)),
  ].filter((r) => r.size);
  const sides = [
    ['to', to],
    ['from', from],
  ];
  const measureSide = async (side, rev, round) => {
    const got = await measureAt(rev, {
      only,
      jobs,
      cache,
      say,
      skip: both,
      ids: round,
      each: (o, r) => {
        if (state !== 'running') return;
        measured[side].set(o.id, r);
        write();
      },
      usedDeps: (d) => {
        used[side] = d;
      },
    });
    built += got?.built || 0;
  };
  const finished = (async () => {
    write();
    for (const round of rounds)
      for (const [side, rev] of sides) {
        if (state !== 'running') return now();
        await measureSide(side, rev, round);
      }
    if (state === 'running') state = 'finished';
    return write();
  })();
  return {
    finished,
    stop: () => {
      if (state === 'running') state = 'stopped';
      return write();
    },
  };
}

// Whether a commit is there to compare with ("." is the working tree; all noughts is what a first push names)
const known = (r) => {
  if (r === '.') return true;
  if (/^0+$/.test(r)) return false;
  try {
    git(['rev-parse', '--verify', '--quiet', `${r}^{commit}`]);
    return true;
  } catch {
    return false;
  }
};
// A commit that is not there: said, in the summary files too, and the run exits 0 (nothing to diff is no failure)
function noCommit(r, { from, to, out, status: file }) {
  const said = `No commit ${r} to compare with: nothing to diff.`;
  console.log(said);
  if (out) writeWhole(out, said + '\n');
  const status = { from, to, state: 'finished', compared: 0, total: 0, differ: 0, rows: 0, unfinished: 0 };
  if (file) writeWhole(file, JSON.stringify(status) + '\n');
  process.exit(0);
}
// The summary as plain text: each row, each object not compared with why, the dependencies, then the counts
function printText(t) {
  for (const r of t.rows) console.log(`${r.object}  ${r.what}: ${r.from} -> ${r.to}`);
  for (const x of t.notMeasured) console.log(`${x.id}  not compared: ${x.why}`);
  if (t.dependencies) console.log(t.dependencies);
  console.log(
    `${t.compared} of ${t.total} objects compared, ${t.from} to ${t.to}: ${counts(t)} (${t.built} built, ${t.seconds.toFixed(1)} s)`,
  );
}
// --clean: every copy and install removed, and said
function clean() {
  const removed = cleanCopies({ olderThan: 0 });
  console.log(`Removed ${removed.length} kept ${removed.length === 1 ? 'copy' : 'copies'} from ${tmpFolder()}.`);
}

async function main() {
  let o;
  try {
    o = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`${e.message}\n\n${USAGE}`);
    process.exitCode = 3;
    return;
  }
  if (o.help) return console.log(USAGE);
  if (o.clean) return clean();
  const { from, to } = o;
  for (const r of [from, to]) if (!known(r)) noCommit(r, o);
  // (copies and installs not made or used for a day: a developer's temporary folder would otherwise fill)
  cleanCopies();
  const job = startDiff(from, to, {
    only: o.only,
    skip: o.skip,
    jobs: o.jobs,
    say: (s) => console.error(s),
    out: o.out,
    status: o.status,
  });
  // a run stopped from outside (a CI step past its time: SIGINT, then SIGTERM) says so in its summary, with what it
  // compared, stops its workers and exits 2
  const stop = (signal) => {
    const t = job.stop();
    keepTimesSoFar();
    stopWorkers();
    console.error(`stopped (${signal}): ${t.compared} of ${t.total} objects compared`);
    process.exit(2);
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  const t = await job.finished;
  if (o.json) console.log(JSON.stringify(t, null, 2));
  else if (o.md) console.log(markdown(t));
  else printText(t);
  if (o.fail && t.rows.length) process.exitCode = 1;
  else if (t.unfinished) process.exitCode = 2;
}

// (run as a command: told by the files' real paths, as a temporary folder on macOS is reached through a link)
if (process.argv[2] === '--worker') await worker(process.argv[3], process.argv.slice(4));
else if (startedDirectly(import.meta.url)) await main();
