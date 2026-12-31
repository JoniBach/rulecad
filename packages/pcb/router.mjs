// The autorouter (an optional peer, loaded by loadRouter) and its repair rounds: routing with the right pipeline, the
// results kept by input (routeStore), and tracks necked down where they pass too close.
import { SUB, holeSize, padNets, smtBounds } from './board-basics.mjs';
import { layerChanges, routeInput } from './route-input.mjs';
import { insidePoints, toSegment } from './geometry.mjs';
import { joinSides, oneBehindOther } from './room.mjs';
import { func, given, maybe, object, reason, refuse } from './given.mjs';

// The autorouter, then repair: its tracks sometimes run too close to, or over, others. Those connections are pulled up and
// routed again together with every good track fixed in place, up to three rounds, keeping the best (on a board too tight
// for it, the checks then say where)
// Routed tracks laid as board elements, for routing round them or checking them (as: what their ids begin with)
const lay = (list, as = 'r') =>
  list.flatMap((t, i) => [
    {
      type: 'pcb_trace',
      pcb_trace_id: `pcb_trace_${as}t${i}`,
      route: t.route,
      source_trace_id: t.source_trace_id,
      subcircuit_id: SUB,
    },
    ...t.vias.map((v, k) => ({
      type: 'pcb_via',
      pcb_via_id: `pcb_via_${as}v${i}x${k}`,
      pcb_trace_id: `pcb_trace_${as}t${i}`,
      ...v,
      layers: v.layers,
      subcircuit_id: SUB,
    })),
  ]);

/**
 * How much work a repair attempt may do (issue #585): `steps`, a count of the router's steps, the same on every machine,
 * so a board's repair gives the same tracks on a busy machine or a slow runner as on an idle one. (Each attempt used to
 * get a minute of clock time, so a busy machine stopped it sooner and came out with other tracks.) 100 000 steps is
 * about what an idle machine did in that minute on the thin-picro module, the one kit board that needs a repair: its
 * attempts run their first 100 000 steps in about ten seconds, then slow to minutes a step, so they never finished in a
 * minute and none does in 100 000 steps either, and the board comes out as it did on an idle machine. (A small crowded
 * board's attempts finish in 5 000 to 11 000.) `seconds` is only a safety stop, far beyond what the steps take: an
 * attempt it stops is counted (rulecad_repair.cut on the board) and the checks warn, as the board may then come out
 * otherwise on another machine. `now` reads the clock (the tests slow it, to stand for a busy machine).
 */
export const repairLimits = { steps: 100000, seconds: 1800, now: () => Date.now() };
export async function defaultRouter(json, toRoute, board) {
  let traces = (await routeOnce(json, toRoute, board)).traces;
  const { runAllChecks } = await import('@tscircuit/checks');
  const problems = async (list) => (await runAllChecks([...json, ...lay(list)])).filter((e) => /_error$/.test(e.type));
  let errors = await problems(traces),
    best = { traces, n: errors.length };
  // What the repair did, for the board's record: its attempts, the most steps one took, and how many the safety clock
  // stopped
  const repair = { attempts: 0, steps: 0, cut: 0 };
  const attempt = async (list, connections, room) => {
    const work = { steps: 0 };
    repair.attempts++;
    try {
      return [...list, ...(await routeOnce([...json, ...lay(list)], connections, room, work)).traces];
    } catch (e) {
      // (the router is not there to try with, where the first route was read back from the cache: said, not passed
      // over as a connection that would not route, which would leave the board as it is without a word)
      if (e.noRouter) throw e;
      if (e.late) repair.cut++;
      return null; // (too tight, or over its work: the caller tries another way)
    } finally {
      repair.steps = Math.max(repair.steps, work.steps);
    }
  };
  // Repair: the connections in errors pulled up and routed again round every good track, each round asking for a little
  // more room than the last (so they don't land in the same squeeze), the best result kept
  for (let round = 0; round < 3 && errors.length; round++) {
    const bad = new Set();
    for (const e of errors)
      for (const m of JSON.stringify(e).matchAll(/pcb_(?:trace_rt|via_rv)(\d+)/g))
        bad.add(traces[Number(m[1])]?.source_trace_id);
    bad.delete(undefined);
    if (!bad.size) break;
    const keep = traces.filter((t) => !bad.has(t.source_trace_id)),
      again = toRoute.filter((c) => bad.has(c.id));
    const roomier = { ...board, clearance: (board.clearance ?? 0.1) + 0.05 * (round + 1) };
    // (too tight together: below, a few are routed one at a time)
    let next = await attempt(keep, again, roomier);
    if (!next && again.length <= 4) {
      // a few go one at a time, each round everything else, the router searching harder if it must
      next = traces;
      for (const c of again)
        for (const effort of [1, 2]) {
          const rest = next.filter((t) => t.source_trace_id !== c.id);
          const routed = await attempt(rest, [c], { ...roomier, effort });
          if (routed) {
            next = routed;
            break;
          } // (else this one won't route this way: the router tries harder, or the next goes)
        }
    }
    if (!next) break; // too tight to better: the best result stands
    traces = next;
    errors = await problems(traces);
    if (errors.length < best.n) best = { traces, n: errors.length };
  }
  traces = best.traces;
  if (board?.neck) traces = await neckDown(json, traces, board.neck);
  return { traces, ...(repair.attempts ? { repair } : {}) };
}

/**
 * Routed tracks still a little too close to another, or to the board's edge: straightened where the router doubled back,
 * moved in from the edge, then necked down where they pass, the segment of each nearest the spot
 * narrowed to neck (the fab's smallest track), which opens the gap. traces as the router gives them; returns them.
 * @param {object[]} json @param {object[]} traces @param {number} neck
 */
export async function neckDown(json, traces, neck) {
  const { runAllChecks } = await import('@tscircuit/checks');
  const out = traces.map((t) => ({ ...t, route: t.route.map((p) => ({ ...p })) }));
  const lay = () =>
    out.map((t, i) => ({
      type: 'pcb_trace',
      pcb_trace_id: `pcb_trace_rt${i}`,
      route: t.route,
      source_trace_id: t.source_trace_id,
      subcircuit_id: SUB,
    }));
  const close = async () =>
    (await runAllChecks([...json, ...lay()])).filter(
      (e) => e.type === 'pcb_trace_error' && /too close|overlap/.test(e.message) && e.center,
    );
  // First, straighten: a routed track's kink by the spot (a bend point between two runs on one layer) is dropped when that
  // leaves fewer problems; the router sometimes doubles back as it leaves its start
  for (const e of await close())
    for (const m of new Set(JSON.stringify(e).match(/pcb_trace_rt\d+/g) || [])) {
      const r = out[Number(m.slice(12))].route,
        before = (await close()).length;
      const k = r
        .map((_, i) => i)
        .filter(
          (i) =>
            i > 0 &&
            i < r.length - 1 &&
            [r[i - 1], r[i], r[i + 1]].every((p) => p.route_type === 'wire' && p.layer === r[i].layer),
        )
        .sort(
          (i, j) =>
            Math.hypot(r[i].x - e.center.x, r[i].y - e.center.y) - Math.hypot(r[j].x - e.center.x, r[j].y - e.center.y),
        )[0];
      if (k === undefined || Math.hypot(r[k].x - e.center.x, r[k].y - e.center.y) > 1) continue;
      const [gone] = r.splice(k, 1);
      if ((await close()).length >= before) r.splice(k, 0, gone); // no better: put it back
    }
  // Then a stretch too close to the board's edge (the router sometimes hugs it): moved in by what it lacks, both its
  // ends (not a pad's end), where that leaves no more problems than before
  const b = json.find((e) => e.type === 'pcb_board'),
    edge =
      b?.outline ||
      (b &&
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([sx, sy]) => ({ x: b.center.x + (sx * b.width) / 2, y: b.center.y + (sy * b.height) / 2 })));
  const inside = (q) => insidePoints(edge, q);
  for (const e of edge ? await close() : []) {
    const short = e.message.match(/board edge \(([\d.]+)mm < ([\d.]+)mm/);
    const m = JSON.stringify(e).match(/pcb_trace_rt(\d+)/);
    if (!short || !m) continue;
    const r = out[Number(m[1])].route,
      by = Number(short[2]) - Number(short[1]) + 0.02;
    const i = r
      .map((_, k) => k)
      .filter((k) => k > 0 && k < r.length - 2 && r[k].route_type === 'wire' && r[k + 1].route_type === 'wire')
      .sort((k, j) => toSegment(e.center, r[k], r[k + 1]) - toSegment(e.center, r[j], r[j + 1]))[0];
    if (i === undefined || toSegment(e.center, r[i], r[i + 1]) > 0.5) continue;
    const near = edge
      .map((q, k) => [q, edge[(k + 1) % edge.length]])
      .sort((u, w) => toSegment(e.center, ...u) - toSegment(e.center, ...w))[0];
    const len = Math.hypot(near[1].x - near[0].x, near[1].y - near[0].y) || 1;
    let n = { x: -(near[1].y - near[0].y) / len, y: (near[1].x - near[0].x) / len };
    if (!inside({ x: e.center.x + n.x * 0.3, y: e.center.y + n.y * 0.3 })) n = { x: -n.x, y: -n.y }; // the way into the board
    const before = (await close()).length,
      was = [r[i], r[i + 1]].map((q) => ({ x: q.x, y: q.y }));
    for (const q of [r[i], r[i + 1]]) {
      q.x += n.x * by;
      q.y += n.y * by;
    }
    if ((await close()).length >= before) [r[i], r[i + 1]].forEach((q, k) => Object.assign(q, was[k])); // no better: put it back
  }
  for (let pass = 0; pass < 4; pass++) {
    // two tracks close along a stretch: the next segment along, until they clear
    const laid = out.map((t, i) => ({
      type: 'pcb_trace',
      pcb_trace_id: `pcb_trace_rt${i}`,
      route: t.route,
      source_trace_id: t.source_trace_id,
      subcircuit_id: SUB,
    }));
    const errors = (await runAllChecks([...json, ...laid])).filter(
      (e) => e.type === 'pcb_trace_error' && /too close/.test(e.message) && e.center,
    );
    let narrowed = false;
    for (const e of errors)
      for (const m of JSON.stringify(e).matchAll(/pcb_trace_rt(\d+)/g)) {
        const r = out[Number(m[1])]?.route;
        if (!r) continue;
        // the nearest segment still at full width (one already necked: the next along)
        const order = r
          .map((_, i) => i)
          .filter((i) => i < r.length - 1 && r[i].route_type === 'wire' && r[i + 1].route_type === 'wire')
          .sort((i, k) => toSegment(e.center, r[i], r[i + 1]) - toSegment(e.center, r[k], r[k + 1]));
        const i = order.find(
          (k) => toSegment(e.center, r[k], r[k + 1]) < 1 && (r[k].width > neck || r[k + 1].width > neck),
        );
        if (i !== undefined) {
          r[i].width = Math.min(r[i].width, neck);
          r[i + 1].width = Math.min(r[i + 1].width, neck);
          narrowed = true;
        }
      }
    if (!narrowed) break;
  }
  return out;
}

// The autorouter's pipelines, tried in order until one routes the board: its own, then its others, each a different search
const PIPELINES = [
  'AutoroutingPipelineSolver',
  'AutoroutingPipelineSolver4',
  'AutoroutingPipelineSolver5',
  'AutoroutingPipelineSolver6',
  'AutoroutingPipelineSolver8',
];

// The route cache: a route per router input, keyed by the SHA-256 (64 hex digits) of the input and the router's
// version. Kept in the store routeStore() was given, else as a file of that name in the folder RULECAD_ROUTE_CACHE
// names; nothing (null) when neither is set. (cad's design sandbox can't write files: its runner sets a store that
// reads the folder and hands what it routed back to the tool, which writes it.) The version is the one pcb names as
// its peer, the only one it routes with (loadRouter refuses another), not the one found installed: so a route is
// found again where the router isn't installed, and a board whose routes are all kept builds without it (issue #885)
let routes = null;
/**
 * Where the autorouter's results are kept, in place of the RULECAD_ROUTE_CACHE folder: `get(key)` gives a route's
 * text (JSON) or undefined, `put(key, text)` keeps one; null goes back to the folder. Keys are 64 hex digits.
 * @param {{ get: (key: string) => string | undefined, put: (key: string, text: string) => void } | null} store
 */
export function routeStore(store) {
  given('routeStore', 'store', store, maybe(object({ get: func, put: func }, 'an object, { get, put }, or null')));
  routes = store;
}
async function routeCache(input) {
  const dir = typeof process !== 'undefined' && process.env?.RULECAD_ROUTE_CACHE;
  if (!dir && !routes) return null;
  const [fs, path, crypto, { default: pj }] = await Promise.all([
    import('node:fs'),
    import('node:path'),
    import('node:crypto'),
    import('./package.json', { with: { type: 'json' } }),
  ]);
  const version = pj.peerDependencies[ROUTER];
  const key = crypto
    .createHash('sha256')
    .update(JSON.stringify([version, input]))
    .digest('hex');
  if (routes) {
    const store = routes;
    return {
      read: () => {
        try {
          const text = store.get(key);
          return text === undefined ? null : JSON.parse(text);
        } catch {
          return null;
        }
      },
      write: (traces) => {
        try {
          store.put(key, JSON.stringify(traces));
        } catch {
          // (a cache that can't be written is only slower)
        }
      },
    };
  }
  const file = path.join(dir, `${key}.json`);
  return {
    read: () => {
      try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch {
        return null;
      }
    },
    // (written whole, to a new file beside it that is then renamed over it: a run stopped part way leaves no file cut
    // short, and a file there that is a link, one a workspace cloned from someone else may carry in its .cache/routes,
    // is replaced, never written through)
    write: (traces) => {
      const temp = path.join(dir, `.${key}.${process.pid}-${crypto.randomBytes(6).toString('hex')}.tmp`);
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(temp, JSON.stringify(traces), { flag: 'wx' });
        fs.renameSync(temp, file);
      } catch {
        fs.rmSync(temp, { force: true }); // (a cache that can't be written is only slower)
      }
    },
  };
}

// A pipeline stepped by hand, so a repair can be held to its work, and to the safety clock (a first route, work null,
// has neither): over either, it throws (over or late), for the repair to try another way; any other error inside the
// router fails this pipeline only
function solve(solver, work, until) {
  try {
    while (!solver.solved && !solver.failed) {
      solver.step();
      if (!work) continue;
      if (++work.steps >= repairLimits.steps && !solver.solved && !solver.failed)
        throw Object.assign(new Error(`a repair took more than ${repairLimits.steps} router steps`), { over: true });
      if (repairLimits.now() > until)
        throw Object.assign(new Error(`a repair ran past its ${repairLimits.seconds} s safety stop`), { late: true });
    }
  } catch (e) {
    if (e.over || e.late) throw e;
    solver.failed = true;
    solver.error = solver.error || e.message;
  }
}

// The autorouter is installed on its own, beside pcb (an optional peer in pcb's package.json): it brings a large tree of
// packages, one fetched from GitHub, and only a board with connections the rules don't draw loads it. Missing, a board
// that needs it says so, with the exact install line (the version pcb is tested with, which its peer range names).
// Another version, installed in its place, is refused rather than used: npm only warns about it, and the tracks it
// draws are not the ones pcb's tests and the route cache's boards were checked with.
export const ROUTER = '@tscircuit/capacity-autorouter';
/**
 * The version of the autorouter installed where pcb finds it, or null when its package.json can't be read.
 * @returns {Promise<string | null>}
 */
async function installedRouterVersion() {
  const { createRequire } = await import('node:module');
  try {
    return createRequire(import.meta.url)(`${ROUTER}/package.json`).version ?? null;
  } catch {
    return null;
  }
}
/**
 * The autorouter's module, or an error that says how to install it when it isn't installed, or is installed at another
 * version than the one pcb names as its peer.
 * @param {() => Promise<any>} [load] how to load it (a test passes its own)
 * @param {() => Promise<string | null>} [installed] the installed router's version (a test passes its own)
 * @returns {Promise<any>}
 */
export async function loadRouter(
  load = () => import('@tscircuit/capacity-autorouter'),
  installed = installedRouterVersion,
) {
  const { default: pj } = await import('./package.json', { with: { type: 'json' } }),
    want = pj.peerDependencies[ROUTER],
    line = `npm install ${ROUTER}@${want}  in the same folder you installed @rulecad/pcb, and build again`;
  let router;
  try {
    router = await load();
  } catch (e) {
    // (only the router itself missing: a router that is there but fails to load says why, as it is)
    if (e?.code !== 'ERR_MODULE_NOT_FOUND' || !String(e.message).includes(`'${ROUTER}'`)) throw e;
    refuse(
      'pcb.router',
      `this board has connections left for the autorouter to draw, and the autorouter isn't installed (it comes separately from @rulecad/pcb): run  ${line}`,
      { field: ROUTER, got: undefined, cause: e },
    );
  }
  const have = await installed();
  if (have !== want)
    refuse(
      'pcb.router',
      `this board has connections left for the autorouter to draw, and the autorouter installed is ${have ? `version ${have}` : 'of a version that cannot be read'}, where @rulecad/pcb draws with version ${want}, the one its boards are checked with: run  ${line}`,
      { field: ROUTER, got: have },
    );
  return router;
}

// The connections routed, those between a pad and the one behind it first (joinSides: the router can't draw a track whose
// ends are at one place), then the rest by the router, round them
async function routeOnce(json, toRoute, board, work = null) {
  const joins = [],
    laid = () => [...json, ...lay(joins, 's')];
  const rest = toRoute.filter((c) => {
    const pads = oneBehindOther(json, c);
    if (pads) joins.push(joinSides(laid(), c, pads, board));
    return !pads;
  });
  if (!joins.length) return routeRest(json, rest, board, work);
  return { traces: [...joins, ...(rest.length ? (await routeRest(laid(), rest, board, work)).traces : [])] };
}

// work: a repair's count of the router's steps, { steps }, shared by every pipeline it tries, bounded by repairLimits;
// a first route has none, and runs as long as the router does
async function routeRest(json, toRoute, board, work) {
  const srj = await routeInput(json, toRoute, board);
  // The router's own pipeline first. If it gives up, one of its later stages throws (its via clean-up can, on a crowded
  // two-sided board: "a layer transition without a via"), or what it hands back fails here (a pad left without a
  // track, a track through a part), the next one: a different search from the start
  const pipelines = [...new Set([board.pipeline || PIPELINES[0], ...PIPELINES])],
    tried = [];
  // A route already found for this very input (RULECAD_ROUTE_CACHE: a folder; cad sets its workspace's .cache/routes):
  // its tracks as the router handed them back, so a board whose routing is unchanged builds in seconds, not the
  // router's minutes, while what comes after routing (repairs, smoothing, the finish) can still change
  const cache = await routeCache([
    srj,
    pipelines,
    board.effort ?? null,
    work ? `repair in ${repairLimits.steps} steps` : 'route',
  ]); // (a repair is read back only under the work it was found with)
  const hit = cache?.read();
  if (hit)
    try {
      return routedTraces({ getOutputSimplifiedPcbTraces: () => structuredClone(hit) }, srj, json);
    } catch {
      // (a stale one: route again)
    }
  // No route kept for this input: now the router is needed, and not before (a board whose routes are all kept builds
  // where the router isn't installed). The autorouter uses JavaScript features from Node 22 (iterator helpers), and
  // stops inside itself on anything older: say what pcb needs instead. pcb states Node 24 (package.json engines, for
  // circuit-to-svg), the number the message gives; routing is left to run on 22 and 23, as it did before.
  // (noRouter, on either refusal: a repair must not take it for a connection too tight to route, and carry on
  // without saying)
  if (Number(process.versions.node.split('.')[0]) < 22)
    refuse(
      'pcb.router',
      `routing a board's remaining connections needs Node 24 or newer, which @rulecad/pcb asks for (this is Node ${process.versions.node}): install a newer Node and build again`,
      { field: 'node', got: process.versions.node, noRouter: true },
    );
  const router = await loadRouter().catch((e) => {
    throw Object.assign(e, { noRouter: true });
  });
  const until = work && repairLimits.now() + repairLimits.seconds * 1000; // the safety stop
  for (const name of pipelines) {
    if (!router[name]) continue;
    let solver;
    try {
      // (effort: how hard it searches: 1, the router's own)
      solver = new router[name](srj, { cacheProvider: null, ...(board.effort ? { effort: board.effort } : {}) });
    } catch (e) {
      tried.push(`${name}: ${reason(e)}`); // (it can't take this board: the next one may)
      continue;
    }
    solve(solver, work, until);
    if (solver.failed) {
      tried.push(`${name}: ${solver.error || 'no reason given'}`);
      continue;
    }
    try {
      const done = routedTraces(solver, srj, json);
      cache?.write(solver.getOutputSimplifiedPcbTraces());
      return done;
    } catch (e) {
      tried.push(`${name}: ${reason(e)}`);
    }
  }
  refuse(
    'pcb.unrouted',
    tried.length > 1
      ? `the autorouter couldn't route every connection, with any of its pipelines (${tried.join('; ')})`
      : tried[0]?.replace(/^\w+: /, '') || 'the autorouter has none of its pipelines',
    { field: 'board.nets', got: board.nets },
  );
}

// What a solved pipeline hands back, as tracks on the board: throws if a pad is left without a track or a track runs
// through a part
function routedTraces(solver, srj, json) {
  // The routes for the connections asked for (the solver also hands back the fixed ones), each from its first pad to
  // its second, as tscircuit records them
  const traces = [],
    asked = new Map(srj.connections.map((c) => [c.name, c.pointsToConnect]));
  const nets = padNets(json);
  // The router hands back each net as pieces of track, named after one of its connections. A piece's ends are named
  // by the pads they finish on; a piece that reaches a one-sided pad on the other layer gets a via there (the router
  // sometimes leaves it out), set back along the piece just clear of the pad, and a short track on the pad's layer.
  const pads = json
    .filter((e) => e.type === 'pcb_smtpad' || e.type === 'pcb_plated_hole')
    .map((e) =>
      e.type === 'pcb_smtpad'
        ? { port: e.pcb_port_id, ...smtBounds(e), layer: e.layer, points: e.points }
        : { port: e.pcb_port_id, x: e.x, y: e.y, ...holeSize(e), layer: null },
    )
    .map((d) => ({ ...d, net: nets.ofPort(d.port) }));
  const within = (d, p) =>
    Math.abs(p.x - d.x) <= d.w / 2 + 1e-6 &&
    Math.abs(p.y - d.y) <= d.h / 2 + 1e-6 &&
    (!d.points || insidePoints(d.points, p));
  // The pad a track's end is on: one of the track's own net (the pad behind it, on the other side of the board, can be
  // another net's: an edge connector's contacts), on the side the end is on if the net has one there, the smallest if
  // it has several
  const padAt = (p, net) => {
    const here = pads.filter((d) => d.net === net && within(d, p)).sort((a, b) => a.w * a.h - b.w * b.h);
    return here.find((d) => !d.layer || d.layer === p.layer) ?? here[0];
  };
  const edge = json.find((e) => e.type === 'pcb_board')?.min_trace_to_pad_edge_clearance ?? 0.1;
  const onto = (pad, p, q) => {
    if (!pad?.layer || p.route_type !== 'wire' || p.layer === pad.layer) return [];
    // (clear of a pad behind it too, on the side the track comes in on)
    const over = [pad, ...pads.filter((d) => d.layer === p.layer && within(d, p))].flatMap((d) => [d.w, d.h]);
    const back = Math.max(...over) / 2 + srj.minViaPadDiameter / 2 + edge;
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1,
      t = Math.min(back / len, 1),
      v = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    return [
      { route_type: 'wire', x: p.x, y: p.y, width: p.width, layer: pad.layer },
      { route_type: 'wire', x: v.x, y: v.y, width: p.width, layer: pad.layer },
      { route_type: 'via', x: v.x, y: v.y, from_layer: pad.layer, to_layer: p.layer },
      { route_type: 'wire', x: v.x, y: v.y, width: p.width, layer: p.layer },
    ];
  };
  // Copper joining the layers: a track may change layer in it, and does in its own net's before another's (the router
  // sees each as a square round its copper, and the squares of two long pads side by side overlap)
  const holes = json
    .filter((e) => e.type === 'pcb_plated_hole' || e.type === 'pcb_via')
    .map((e) => ({ e, net: e.type === 'pcb_via' ? nets.ofTrace(e.pcb_trace_id) : nets.ofPort(e.pcb_port_id) }));
  const holesFor = (net) => [...holes.filter((h) => h.net === net), ...holes.filter((h) => h.net !== net)];
  // A connection's end that isn't on a pad (a kept escape's end) stands for its pin
  const ends = srj.connections
    .flatMap((c) => c.pointsToConnect.map((q) => ({ ...q, net: nets.ofPort(q.pcb_port_id) })))
    .filter((q) => !padAt(q, q.net));
  const endAt = (p, net) => {
    const q = ends.find((e) => e.net === net && Math.hypot(e.x - p.x, e.y - p.y) < 0.02);
    return q && { port: q.pcb_port_id, layer: null, w: 0, h: 0, stub: true };
  };
  const viaStub = []; // pins reached at a kept escape's end: the track ends there, not on the pad, so it isn't marked as the pad's
  for (const t of solver.getOutputSimplifiedPcbTraces()) {
    if (!asked.has(t.connection_name)) continue;
    const net = nets.ofPort(asked.get(t.connection_name)[0].pcb_port_id);
    for (const piece of layerChanges(
      t.route.map((p) => ({ ...p })),
      holesFor(net).map((h) => h.e),
    ))
      traces.push(finish(piece, t.connection_name, net));
  }
  function finish(piece, name, net) {
    let route = piece;
    const [first, last] = [route[0], route.at(-1)].map((p) => padAt(p, net) ?? endAt(p, net));
    const head = onto(first, route[0], route[1] || route[0]),
      tail = onto(last, route.at(-1), route.at(-2) || route.at(-1));
    if (head.length) route = [...head, ...route.slice(1)];
    if (tail.length)
      route = [
        ...route.slice(0, -1),
        ...tail
          .reverse()
          .map((q) => (q.route_type === 'via' ? { ...q, from_layer: q.to_layer, to_layer: q.from_layer } : q)),
      ];
    if (first) {
      if (first.stub) viaStub.push(first.port);
      else route[0].start_pcb_port_id = first.port;
    }
    if (last) {
      if (last.stub) viaStub.push(last.port);
      else route.at(-1).end_pcb_port_id = last.port;
    }
    return {
      route,
      source_trace_id: name,
      vias: route
        .filter((p) => p.route_type === 'via')
        .map((p) => ({
          x: p.x,
          y: p.y,
          hole_diameter: srj.minViaHoleDiameter,
          outer_diameter: srj.minViaPadDiameter,
          layers: ['top', 'bottom'],
          from_layer: p.from_layer,
          to_layer: p.to_layer,
        })),
    };
  }
  // Every pad asked for has a track (a pad counts as reached when another pad of the same pin, joined in its part, is)
  const pinOf = new Map(
    json
      .filter((e) => e.type === 'pcb_port')
      .map((e) => {
        const sp = json.find((x) => x.type === 'source_port' && x.source_port_id === e.source_port_id);
        return [e.pcb_port_id, `${sp?.source_component_id}:${sp?.name}`];
      }),
  );
  const reached = new Set(
    [...traces.flatMap((t) => [t.route[0].start_pcb_port_id, t.route.at(-1).end_pcb_port_id]), ...viaStub].map((id) =>
      pinOf.get(id),
    ),
  );
  const missing = srj.connections
    .flatMap((c) => c.pointsToConnect)
    .filter((p) => !reached.has(pinOf.get(p.pcb_port_id)));
  if (missing.length)
    refuse(
      'pcb.unrouted',
      `the autorouter left ${missing.length} pads without a track (first: ${missing[0].port_selector})`,
      { field: 'board.nets', got: missing[0].port_selector },
    );
  return { traces };
}
