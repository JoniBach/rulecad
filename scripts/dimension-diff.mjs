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
//   node scripts/dimension-diff.mjs [from] [to]   from: a commit (HEAD by default); to: a commit, or . for the working
//                                                  tree (the default). Prints the table at the end
//     --md              the table as Markdown, for a pull request
//     --json            every difference as JSON
//     --only <text>     only objects whose name (workspace/project/object) holds the text
//     --skip <text>     objects whose name holds the text are not built, and are listed as not measured (given more
//                       than once, each); one made from the same files at both commits is still known to be the same
//     --jobs <n>        builds at once (4)
//     --out <file>      the Markdown summary, written afresh each time an object is compared, and when the run is
//                       stopped (SIGTERM, SIGINT): a run that does not finish still leaves the rows it compared
//     --status <file>   the same as JSON: { state, compared, total, differ, notMeasured, ... }
//     --fail            exit 1 when anything differs (a step that must move nothing)
//   Exit 2 when an object that was meant to be compared was not (stopped for its memory, or the run stopped before it
//   got there); objects left out with --skip don't count. Exit 1 with --fail when anything differs; else 0.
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
// what changed is built: from a copy of that commit's files under the system's temporary folder (git archive, never a worktree), using this checkout's installed dependencies.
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

export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const SCOPE = ['packages', 'examples', 'package.json', 'package-lock.json'];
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
// measured afresh, not compared with a cached one that lacks it (2: corners, centres, spreads, holes' ways, assemblies)
const MEASURES = 2;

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
const TMP = path.join(os.tmpdir(), 'rulecad-dimension-diff');
// The slow results cad keeps by what decides them (an optimisation's densities: the problem, topopt's solver, the FE's
// code with its threads backend and cad's own code that readies the problem, cad's densitiesKey; a lamina's stages:
// every module of flexures and of the FE and the stage's inputs), so the same in any commit
// that has the same of each: shared by every commit's copy, and kept between runs. cad reads and writes them only in a
// plain folder inside the workspace (a link out of it is refused: a cloned workspace's .cache/ must not reach elsewhere),
// so they are copied in before a workspace's builds (seedShared) and what the builds added is copied back (keepShared).
export const SHARED = ['densities', 'stages'];
const workspacesOf = (tree) => new Set([...tree.keys()].map(workspaceOf).filter(Boolean));
// (cp with force off: a file already there is left as it is, so a copy only ever adds what the other side lacks)
const addFiles = (from, to) => fs.cpSync(from, to, { recursive: true, force: false, errorOnExist: false });
const seedShared = (dir, tree, slow) => {
  for (const ws of workspacesOf(tree))
    for (const kind of SHARED) {
      const at = path.join(dir, ws, '.cache', kind),
        to = path.join(slow, kind);
      fs.mkdirSync(to, { recursive: true });
      let was = null;
      try {
        was = fs.lstatSync(at);
      } catch {
        // (nothing there yet)
      }
      if (was?.isSymbolicLink()) {
        // (a copy made before the folders were copied, when they were links, which cad no longer follows)
        try {
          fs.unlinkSync(at);
        } catch {
          fs.rmdirSync(at);
        }
      }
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
      if (st?.isDirectory()) addFiles(at, path.join(slow, kind));
    }
}
/**
 * A copy of a tree's files, with this checkout's dependencies linked in, the tree's own packages as @rulecad/*, and
 * each workspace's slow results (SHARED) copied in from one folder.
 * @param {string} rev @param {Map<string, string>} tree @param {string} slow the shared folder @returns {string} the copy
 */
export function materialise(rev, tree, slow) {
  const dir = path.join(TMP, sha([...tree].sort()).slice(0, 16)),
    done = path.join(dir, '.complete');
  if (fs.existsSync(done)) {
    seedShared(dir, tree, slow);
    return dir;
  }
  fs.mkdirSync(dir, { recursive: true });
  if (rev === '.')
    for (const f of tree.keys()) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    }
  else
    execFileSync('tar', ['-x', '-f', '-', '-C', dir], {
      input: execFileSync(
        'git',
        [
          'archive',
          '--format=tar',
          rev,
          '--',
          ...SCOPE.filter((s) => [...tree.keys()].some((f) => f === s || f.startsWith(`${s}/`))),
        ],
        { cwd: ROOT, maxBuffer: 1 << 30 },
      ),
      maxBuffer: 1 << 30,
    });
  const link = (to, at) => {
    if (!fs.existsSync(at)) fs.symlinkSync(to, at, 'junction');
  };
  const nm = path.join(dir, 'node_modules');
  fs.mkdirSync(path.join(nm, '@rulecad'), { recursive: true });
  for (const e of fs.readdirSync(path.join(ROOT, 'node_modules')))
    if (!['@rulecad', '.bin', '.package-lock.json'].includes(e))
      link(path.join(ROOT, 'node_modules', e), path.join(nm, e));
  for (const p of fs.readdirSync(path.join(dir, 'packages'))) {
    const pj = path.join(dir, 'packages', p, 'package.json');
    if (fs.existsSync(pj))
      link(path.join(dir, 'packages', p), path.join(nm, JSON.parse(fs.readFileSync(pj, 'utf8')).name));
    const own = path.join(ROOT, 'packages', p, 'node_modules'); // (a package's own copy of a dependency, as npm placed it)
    if (fs.existsSync(own)) link(own, path.join(dir, 'packages', p, 'node_modules'));
  }
  seedShared(dir, tree, slow);
  fs.writeFileSync(done, rev);
  return dir;
}

// The workers running now, so a run that is stopped stops them too
const live = new Set();
/** Stops every worker running now (a run that is itself being stopped). */
export const stopWorkers = () => {
  for (const p of live) p.kill('SIGKILL');
};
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
    const restart = await new Promise((resolve) => {
      // (resolve, not join: a workspace on another drive, as a temporary folder is on Windows, is an absolute path)
      const home = path.resolve(dir, ws),
        env = {
          ...process.env,
          DIMENSION_DIFF_LIMIT_MB: String(limit),
          CAD_WORKSPACE: home,
          CAD_TRUST: '1',
          CAD_TRUSTED: path.join(dir, '.trusted.json'),
        };
      const p = spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker', dir, ...left], {
        cwd: home,
        env,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      live.add(p);
      let buf = '',
        again = false,
        since = Date.now(); // (when the build under way began, or the worker if none has said yet)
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
      p.stdout.on('data', (d) => {
        buf += d;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i);
          buf = buf.slice(i + 1);
          try {
            const m = JSON.parse(line);
            if (m.restart) again = true;
            else if (m.stopped) stopped(m);
            else if (m.begin) {
              since = Date.now();
              began(m.begin);
            } else {
              out.set(m.n, m.r);
              each(m.n, m.r, m.ms);
            }
          } catch {
            // (a line that isn't a message (something else the run printed): skipped)
          }
        }
      });
      p.on('close', (code) => {
        live.delete(p);
        if (!again) for (const n of left) if (!out.has(n)) out.set(n, { error: `the build stopped (exit ${code})` });
        resolve(again);
      });
    });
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

/**
 * Each object's measures at a commit: from the cache by its key, else built, cheapest first.
 * @param {string} rev
 * @param {{ only?: string, jobs?: number, cache?: string, say?: (s: string) => void, skip?: Set<string>,
 *   ids?: Set<string>, each?: (o: ReturnType<typeof objectsOf>[number], r: object) => void,
 *   began?: (o: ReturnType<typeof objectsOf>[number]) => void }} [o]
 *   skip: keys not to build (made from the same files on the other side: the same by construction); ids: only these
 *   objects (by name), when given; each: told every measure as it is known (read back or built); began: told each
 *   object as its build starts
 * @returns {Promise<{ objects: ReturnType<typeof objectsOf>, measures: Map<string, object>, built: number }>}
 */
export async function measuresAt(
  rev,
  { only, jobs = 4, cache = CACHE, say = () => {}, skip = new Set(), ids, each = () => {}, began = () => {} } = {},
) {
  const tree = treeOf(rev),
    objects = objectsOf(tree).filter((o) => (!only || o.id.includes(only)) && (!ids || ids.has(o.id))),
    measures = new Map();
  fs.mkdirSync(cache, { recursive: true });
  const kept = (o) => path.join(cache, `${o.key}.${MEASURES}.json`),
    limit = memoryLimit(jobs);
  // (an object stopped for its memory is kept too: built again only with more memory than it was stopped at)
  // (a kept file that does not read, as a run stopped mid-write could once leave, is built again)
  const readKept = (o) => {
    try {
      return JSON.parse(fs.readFileSync(kept(o), 'utf8'));
    } catch {
      return null;
    }
  };
  for (const o of objects) {
    const r = fs.existsSync(kept(o)) ? readKept(o) : null;
    if (r && typeof r === 'object') {
      if (!(r.memory < limit)) {
        measures.set(o.id, r);
        each(o, r);
      }
    }
  }
  const times = readTimes(cache),
    due = cheapestFirst(
      objects.filter((o) => !measures.has(o.id) && !skip.has(o.key)),
      times,
    );
  if (due.length) {
    say(`building ${due.length} of ${objects.length} objects at ${rev}`);
    const slow = path.join(cache, 'slow'),
      dir = materialise(rev, tree, slow),
      // a few workers, each building a run of one workspace's objects; the runs in order, cheapest first
      queue = runsOf(due, jobs > 1 ? 8 : 32);
    // (each kept as it comes, so a run that is stopped keeps what it built)
    let count = 0,
      t = Date.now();
    const begin = (o) => {
      building.set(o.id, { since: Date.now(), cache });
      began(o);
    };
    const keep = (o, r, ms) => {
      building.delete(o.id);
      measures.set(o.id, r);
      if (!r.error || r.memory) writeWhole(kept(o), JSON.stringify(r));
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
    const go = async () => {
      for (let q; (q = queue.shift());) {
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
    await Promise.all(Array.from({ length: Math.max(1, jobs) }, go));
    // a failure is built again once, alone in its workspace: workers sharing a workspace can meet as cad copies a kit
    // rule set into its rules/ (one reads the file while the other writes it); a real failure fails again
    // (one stopped for its memory would only be stopped again)
    const again = due.filter((o) => measures.get(o.id)?.error && !measures.get(o.id).memory);
    for (const { ws, list } of runsOf(
      [...again].sort((x, y) => (x.ws < y.ws ? -1 : x.ws > y.ws ? 1 : 0)),
      Infinity,
    )) {
      const at = new Map(list.map((o) => [workerName(o), o]));
      count -= list.length;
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
  }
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
/**
 * Every measure that differs between two sets of measures, object by object.
 * @param {{ objects: { id: string, key: string }[], measures: Map<string, object> }} a @param {typeof a} b
 * @returns {{ rows: { object: string, what: string, from: string, to: string }[], same: number, unchanged: number }}
 *   unchanged: objects built from the same files at both (not compared, the same by construction)
 */
export function compare(a, b) {
  const rows = [];
  const keyA = new Map(a.objects.map((o) => [o.id, o.key]));
  const keyB = new Map(b.objects.map((o) => [o.id, o.key]));
  let unchanged = 0,
    alike = 0;
  for (const id of [...new Set([...keyA.keys(), ...keyB.keys()])].sort()) {
    if (keyA.get(id) && keyA.get(id) === keyB.get(id)) {
      unchanged++;
      continue;
    }
    const before = rows.length;
    const add = (what, from, to) => rows.push({ object: id, what, from: shown(from), to: shown(to) });
    objectRows(a.measures.get(id), b.measures.get(id), add);
    if (rows.length === before) alike++;
  }
  return { rows, same: alike, unchanged };
}

// ---------- a run: the commit under test first, cheapest first, each object compared as soon as both sides are known ----------
// How long an object may have taken when it was last built (ms) and still be in the first round
const QUICK = 60000;
// Why an object left out with --skip is not measured
const SKIPPED = 'left out of this run (--skip)';
const keysOf = (list) => new Map(list.map((o) => [o.id, o.key]));
// Why an object is not compared yet, or null when it is (made from the same files at both, or measured at each commit
// that has it, neither stopped for its memory)
function whyNot(id, { keyA, keyB, measured, skipped, state }) {
  const ka = keyA.get(id),
    kb = keyB.get(id);
  if (ka && ka === kb) return null;
  if (skipped.has(id)) return SKIPPED;
  const x = measured.from.get(id),
    y = measured.to.get(id),
    stopped = [x, y].find((r) => r?.memory);
  if (stopped) return stopped.error;
  if ((ka && !x) || (kb && !y))
    return state === 'running'
      ? 'not measured yet'
      : state === 'stopped'
        ? 'the run was stopped first'
        : 'not measured';
  return null;
}
/**
 * Where a run stands: how many of how many objects are compared, the rows that differ among those, and each object not
 * measured with why. An object is compared when it is made from the same files at both commits, or measured at each.
 * @param {{ from: string, to: string, objects: { from: { id: string, key: string }[], to: { id: string, key: string }[] },
 *   measured: { from: Map<string, object>, to: Map<string, object> }, skipped?: Set<string>,
 *   state?: 'running' | 'finished' | 'stopped', built?: number, seconds?: number }} s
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
}) {
  const keyA = keysOf(objects.from),
    keyB = keysOf(objects.to),
    ids = [...new Set([...keyA.keys(), ...keyB.keys()])].sort(),
    done = new Set(),
    notMeasured = [];
  for (const id of ids) {
    const why = whyNot(id, { keyA, keyB, measured, skipped, state });
    if (why) notMeasured.push({ id, why });
    else done.add(id);
  }
  const pick = (list) => list.filter((o) => done.has(o.id)),
    {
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
    // (not measured for want of time or memory: what makes a run unfinished; those left out with --skip are not)
    unfinished: notMeasured.filter((x) => x.why !== SKIPPED).length,
    built,
    seconds,
  };
}
const STATE = {
  running: ' so far (the run had not finished when this was written)',
  stopped: ' (the run was stopped before it finished)',
  finished: '',
};
/**
 * A run's summary as Markdown: first how many of how many objects were compared, then the rows that differ, then the
 * objects not measured, each with why (a row missing for one of those says nothing about it).
 * @param {ReturnType<typeof tally>} t @returns {string}
 */
export function markdown(t) {
  return [
    `Dimension diff, ${t.from} to ${t.to}: ${t.compared} of ${t.total} objects compared${STATE[t.state]}.`,
    '',
    `${t.unchanged} made from the same files at both, ${t.same} built again alike, ${t.differ} differ (${t.state === 'finished' ? `${t.built} built, ` : ''}${t.seconds.toFixed(1)} s).`,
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
          `Not measured (${t.notMeasured.length}): the table says nothing of these.`,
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

/**
 * Starts a run: the commit under test (to) measured first, then the one it is compared with (from), the quick objects
 * of both (by the times kept) before the slow ones of both. The summary (out, Markdown; status, JSON) is written
 * afresh each time an object is measured, so a run stopped at any point leaves what it compared; stop() marks it
 * stopped and writes it once more.
 * @param {string} from @param {string} to
 * @param {{ only?: string, skip?: string[], jobs?: number, cache?: string, say?: (s: string) => void, out?: string,
 *   status?: string, objectsAt?: (rev: string) => { id: string, key: string, ws: string }[],
 *   measureAt?: typeof measuresAt, quick?: number }} [o]
 *   objectsAt and measureAt: how a commit's objects are listed and measured (a test gives its own)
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
  } = {},
) {
  const t0 = Date.now(),
    pick = (list) => list.filter((o) => !only || o.id.includes(only)),
    objects = { from: pick(objectsAt(from)), to: pick(objectsAt(to)) },
    keyA = keysOf(objects.from),
    keyB = keysOf(objects.to),
    unchanged = (id) => keyA.get(id) && keyA.get(id) === keyB.get(id),
    ids = [...new Set([...keyA.keys(), ...keyB.keys()])].filter((id) => !unchanged(id)),
    skipped = new Set(ids.filter((id) => skip.some((x) => x && id.includes(x)))),
    measured = { from: new Map(), to: new Map() };
  // the same files at both: the same by construction, never built (by key: what is built from them)
  const keysThere = new Set(keyB.values()),
    both = new Set(objects.from.map((o) => o.key).filter((k) => keysThere.has(k)));
  let state = 'running',
    built = 0;
  const now = () => tally({ from, to, objects, measured, skipped, state, built, seconds: (Date.now() - t0) / 1000 });
  const write = () => {
    const t = now();
    if (out) writeWhole(out, markdown(t) + '\n');
    if (status) writeWhole(status, JSON.stringify(statusOf(t)) + '\n');
    return t;
  };
  const times = readTimes(cache),
    due = ids.filter((id) => !skipped.has(id)),
    rounds = [
      new Set(due.filter((id) => !(times[id] >= quick))),
      new Set(due.filter((id) => times[id] >= quick)),
    ].filter((r) => r.size);
  const finished = (async () => {
    write();
    for (const round of rounds)
      for (const [side, rev] of [
        ['to', to],
        ['from', from],
      ]) {
        if (state !== 'running') return now();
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
        });
        built += got?.built || 0;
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

const flag = (f) => process.argv.includes(f),
  opt = (f) => {
    const i = process.argv.indexOf(f);
    return i > 0 ? process.argv[i + 1] : undefined;
  },
  every = (f) => process.argv.filter((_, i, all) => all[i - 1] === f),
  VALUED = ['--only', '--jobs', '--skip', '--out', '--status'];
if (process.argv[2] === '--worker') await worker(process.argv[3], process.argv.slice(4));
else if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const pos = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !VALUED.includes(all[i - 1]));
  const [from = 'HEAD', to = '.'] = pos,
    known = (r) =>
      r === '.' ||
      (!/^0+$/.test(r) &&
        (() => {
          try {
            git(['rev-parse', '--verify', '--quiet', `${r}^{commit}`]);
            return true;
          } catch {
            return false;
          }
        })());
  for (const r of [from, to])
    if (!known(r)) {
      const said = `No commit ${r} to compare with: nothing to diff.`;
      console.log(said);
      if (opt('--out')) writeWhole(opt('--out'), said + '\n');
      if (opt('--status'))
        writeWhole(
          opt('--status'),
          JSON.stringify({ from, to, state: 'finished', compared: 0, total: 0, differ: 0, rows: 0, unfinished: 0 }) +
            '\n',
        );
      process.exit(0);
    }
  const job = startDiff(from, to, {
    only: opt('--only'),
    skip: every('--skip'),
    jobs: Number(opt('--jobs') || 4),
    say: (s) => console.error(s),
    out: opt('--out'),
    status: opt('--status'),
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
  if (flag('--json')) console.log(JSON.stringify(t, null, 2));
  else if (flag('--md')) console.log(markdown(t));
  else {
    for (const r of t.rows) console.log(`${r.object}  ${r.what}: ${r.from} -> ${r.to}`);
    for (const x of t.notMeasured) console.log(`${x.id}  not measured: ${x.why}`);
    console.log(
      `${t.compared} of ${t.total} objects compared, ${from} to ${to}: ${t.unchanged} made from the same files, ${t.same} built again alike, ${t.differ} differ (${t.built} built, ${t.seconds.toFixed(1)} s)`,
    );
  }
  if (flag('--fail') && t.rows.length) process.exitCode = 1;
  else if (t.unfinished) process.exitCode = 2;
}
