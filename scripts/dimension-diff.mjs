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
//                                                  tree (the default). Prints the table; exit 0 either way
//     --md            the table as Markdown, for a pull request
//     --json          every difference as JSON
//     --only <text>   only objects whose name (workspace/project/object) holds the text
//     --jobs <n>      builds at once (4)
//     --fail          exit 1 when anything differs (a step that must move nothing)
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
// and kept between runs (.cache/dimension-diff/slow/); and a worker whose memory has passed DIMENSION_DIFF_RSS_MB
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
    try {
      r = await measureNamed(n, { build, locate, assembly });
    } catch (e) {
      r = {
        error: String(e?.message || e)
          .split('\n')[0]
          .slice(0, 200),
      };
    }
    log(JSON.stringify({ n, r }));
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
// that has the same of each: shared by every commit's copy, and kept between runs
export const SHARED = ['densities', 'stages'];
const linkShared = (dir, tree, slow) => {
  for (const ws of new Set([...tree.keys()].map(workspaceOf).filter(Boolean)))
    for (const kind of SHARED) {
      const at = path.join(dir, ws, '.cache', kind),
        to = path.join(slow, kind);
      fs.mkdirSync(to, { recursive: true });
      fs.mkdirSync(path.dirname(at), { recursive: true });
      let was = null;
      try {
        was = fs.lstatSync(at);
      } catch {
        // (nothing there yet)
      }
      if (was?.isSymbolicLink()) {
        try {
          fs.unlinkSync(at);
        } catch {
          fs.rmdirSync(at);
        }
      } else if (was) fs.rmSync(at, { recursive: true, force: true }); // (a copy made with another shared folder, or none)
      fs.symlinkSync(to, at, 'junction');
    }
};
/**
 * A copy of a tree's files, with this checkout's dependencies linked in, the tree's own packages as @rulecad/*, and
 * each workspace's slow results (SHARED) linked to one folder.
 * @param {string} rev @param {Map<string, string>} tree @param {string} slow the shared folder @returns {string} the copy
 */
export function materialise(rev, tree, slow) {
  const dir = path.join(TMP, sha([...tree].sort()).slice(0, 16)),
    done = path.join(dir, '.complete');
  if (fs.existsSync(done)) {
    linkShared(dir, tree, slow);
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
  linkShared(dir, tree, slow);
  fs.writeFileSync(done, rev);
  return dir;
}

/**
 * Builds a workspace's objects in workers: one, and a fresh one for the rest whenever a worker stops for its memory.
 * @param {string} dir a commit's copy @param {string} ws @param {string[]} names project/object
 * @param {(n: string, r: object) => void} [each] @param {number} [limit] MB past which a worker is stopped mid-build
 * @returns {Promise<Map<string, object> & { workers: number }>}
 */
export async function run(dir, ws, names, each = () => {}, limit = memoryLimit()) {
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
      let buf = '',
        again = false;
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
          each(n, r);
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
            else {
              out.set(m.n, m.r);
              each(m.n, m.r);
            }
          } catch {
            // (a line that isn't a message (something else the run printed): skipped)
          }
        }
      });
      p.on('close', (code) => {
        if (!again) for (const n of left) if (!out.has(n)) out.set(n, { error: `the build stopped (exit ${code})` });
        resolve(again);
      });
    });
    left = restart ? left.filter((n) => !out.has(n)) : [];
  }
  return Object.assign(out, { workers });
}

/**
 * Each object's measures at a commit: from the cache by its key, else built.
 * @param {string} rev @param {{ only?: string, jobs?: number, cache?: string, say?: (s: string) => void, skip?: Set<string> }} [o]
 *   skip: keys not to build (made from the same files on the other side: the same by construction)
 * @returns {Promise<{ objects: ReturnType<typeof objectsOf>, measures: Map<string, object>, built: number }>}
 */
export async function measuresAt(
  rev,
  { only, jobs = 4, cache = path.join(ROOT, '.cache', 'dimension-diff'), say = () => {}, skip = new Set() } = {},
) {
  const tree = treeOf(rev),
    objects = objectsOf(tree).filter((o) => !only || o.id.includes(only)),
    measures = new Map();
  fs.mkdirSync(cache, { recursive: true });
  const kept = (o) => path.join(cache, `${o.key}.${MEASURES}.json`),
    limit = memoryLimit(jobs);
  // (an object stopped for its memory is kept too: built again only with more memory than it was stopped at)
  for (const o of objects)
    if (fs.existsSync(kept(o))) {
      const r = JSON.parse(fs.readFileSync(kept(o), 'utf8'));
      if (!(r.memory < limit)) measures.set(o.id, r);
    }
  const due = objects.filter((o) => !measures.has(o.id) && !skip.has(o.key));
  if (due.length) {
    say(`building ${due.length} of ${objects.length} objects at ${rev}`);
    const dir = materialise(rev, tree, path.join(cache, 'slow')),
      queue = [];
    // a few workers, each in one workspace (the workspace is where cad looks for rules), each given a share of it
    const byWs = Map.groupBy
      ? Map.groupBy(due, (o) => o.ws)
      : due.reduce((m, o) => m.set(o.ws, [...(m.get(o.ws) || []), o]), new Map());
    for (const [ws, list] of byWs) {
      const n = Math.max(1, Math.min(jobs, Math.ceil(list.length / 8)));
      for (let i = 0; i < n; i++) queue.push({ ws, list: list.filter((_, k) => k % n === i) });
    }
    // (each kept as it comes, so a run that is stopped keeps what it built)
    let n = 0,
      t = Date.now();
    const keep = (o, r) => {
      measures.set(o.id, r);
      if (!r.error || r.memory) fs.writeFileSync(kept(o), JSON.stringify(r));
      n++;
      if (Date.now() - t > 30000 || n === due.length) {
        t = Date.now();
        say(`  ${n} of ${due.length} built at ${rev}`);
      }
    };
    const go = async () => {
      for (let q; (q = queue.shift());) {
        const at = new Map(q.list.map((o) => [workerName(o), o]));
        const got = await run(dir, q.ws, [...at.keys()], (n, r) => keep(at.get(n), r), limit);
        for (const [n, o] of at) if (!measures.has(o.id)) keep(o, got.get(n));
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, jobs) }, go));
    // a failure is built again once, alone in its workspace: workers sharing a workspace can meet as cad copies a kit
    // rule set into its rules/ (one reads the file while the other writes it); a real failure fails again
    // (one stopped for its memory would only be stopped again)
    const again = due.filter((o) => measures.get(o.id)?.error && !measures.get(o.id).memory),
      byWs2 = again.reduce((m, o) => m.set(o.ws, [...(m.get(o.ws) || []), o]), new Map());
    for (const [ws, list] of byWs2) {
      const at = new Map(list.map((o) => [workerName(o), o]));
      n -= list.length;
      const got = await run(dir, ws, [...at.keys()], (k, r) => keep(at.get(k), r));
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

const flag = (f) => process.argv.includes(f),
  opt = (f) => {
    const i = process.argv.indexOf(f);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
if (process.argv[2] === '--worker') await worker(process.argv[3], process.argv.slice(4));
else if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const pos = process.argv
    .slice(2)
    .filter((a, i, all) => !a.startsWith('--') && !['--only', '--jobs'].includes(all[i - 1]));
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
      console.log(`No commit ${r} to compare with: nothing to diff.`);
      process.exit(0);
    }
  const o = { only: opt('--only'), jobs: Number(opt('--jobs') || 4), say: (s) => console.error(s) };
  const t0 = Date.now(),
    there = new Set(objectsOf(treeOf(to)).map((x) => x.key)),
    both = new Set(
      objectsOf(treeOf(from))
        .map((x) => x.key)
        .filter((k) => there.has(k)),
    );
  const a = await measuresAt(from, { ...o, skip: both }),
    b = await measuresAt(to, { ...o, skip: both }),
    { rows, same: alike, unchanged } = compare(a, b);
  const head = `${a.objects.length} objects at ${from}, ${b.objects.length} at ${to}: ${unchanged} built from the same files, ${alike} rebuilt alike, ${new Set(rows.map((r) => r.object)).size} differ (${a.built + b.built} built, ${((Date.now() - t0) / 1000).toFixed(1)} s)`;
  if (flag('--json')) console.log(JSON.stringify({ from, to, unchanged, same: alike, rows }, null, 2));
  else if (flag('--md'))
    console.log(
      [
        `Dimension diff, ${from} to ${to}: ${head}.`,
        '',
        ...(rows.length
          ? [
              '| Object | What | From | To |',
              '|---|---|---|---|',
              ...rows.map((r) => `| ${r.object} | ${r.what} | ${r.from} | ${r.to} |`),
            ]
          : ['Nothing drawn differs.']),
      ].join('\n'),
    );
  else {
    for (const r of rows) console.log(`${r.object}  ${r.what}: ${r.from} -> ${r.to}`);
    console.log(head);
  }
  if (flag('--fail') && rows.length) process.exitCode = 1;
}
