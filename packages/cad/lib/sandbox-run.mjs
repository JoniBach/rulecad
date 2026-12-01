// The sandbox's runner: reads { js, values, meta } on stdin, runs the design's main(values), and writes its parts'
// faces (and the rules it read) as JSON on stdout. Started by sandbox.mjs, under Node's permission model.
// A board design (board set) gets v.pcb, the board engine, and what it hands back is built into Circuit JSON here:
// the reply carries that circuit (and the matrix, and a cloned board's source) in place of parts, and the tool makes
// the board's solid from it. Routes the autorouter found are read from the tool's route cache and handed back.
import fs from 'node:fs';
import path from 'node:path';
import * as shapes from '@rulecad/shapes';
import * as flexures from '@rulecad/flexures';
import * as gears from '@rulecad/gears';
import * as motors from '@rulecad/motors';
import { designFrames } from './frames.mjs';
import { designFixings } from './fixings.mjs';
import { designShapes } from './designshapes.mjs';
import { named, faces, unpack, watch } from './parts.mjs';
import { lineOf } from './errors.mjs';
import { keeper, STAGES_MOST, ROUTES_MOST } from './kept.mjs';
import { IMPORTED } from './sandbox-hooks.mjs';

for (const k of ['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest', 'Request', 'Response']) delete globalThis[k];
// and the ways round the import hook that process itself offers: Node's own modules by name, its internals, other
// processes. (sandbox.mjs's header says what this does and doesn't promise.)
const exit = process.exit.bind(process);
for (const k of [
  'getBuiltinModule',
  'binding',
  '_linkedBinding',
  'dlopen',
  'kill',
  '_kill',
  '_getActiveHandles',
  '_getActiveRequests',
  '_debugProcess',
  '_startProfilerIdleNotifier',
]) {
  if (k in process) Object.defineProperty(process, k, { value: undefined, configurable: false, writable: false });
}
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const { js, values, meta, engine, optional, stages, bound, board } = JSON.parse(Buffer.concat(chunks).toString('utf8')),
  context = bound?.fixings;
// A lamina's slow stages: read from the tool's cache (the workspace is readable), and what this run makes handed back
// with the parts for the tool to write (this process can't), up to the cap the tool takes (kept.mjs: past it, a stage
// is used but not kept)
const stageKeeper = keeper(STAGES_MOST),
  kept = stageKeeper.kept; // (what this run made of them)
// A file of a cache folder, read only where it really is in that folder: a cloned workspace may hold its own .cache/,
// and a stage's file there that is a link to a file elsewhere (a key in the user's home folder) would be read, under
// the permission model, which follows links, and handed to the design. Such a file is a miss: the stage is made afresh.
// The folder itself the tool hands over only where its real path is inside the workspace (sandbox.mjs ownFolder), so
// here a key must name a file directly in it (no folder in the key) that is not itself a link. (Not by real path: the
// native one spells a Windows folder by its long name where the permission model was given its short one, and refuses
// the read; Node's own is refused the lstat of /var on macOS.)
const fromFolder = (dir) => (k) => {
  if (!dir) return undefined;
  const f = path.join(dir, `${k}.json`);
  if (path.dirname(f) !== path.resolve(dir)) return undefined;
  try {
    return fs.lstatSync(f).isFile() ? fs.readFileSync(f, 'utf8') : undefined;
  } catch {
    return undefined;
  }
};
if (stages)
  flexures.laminaCache({
    salt: stages.salt,
    get: fromFolder(stages.dir),
    put: stageKeeper.put,
  });
// A board's engine: @rulecad/pcb, loaded only for a board design, its mount bound to the workspace's thread sets (as
// data, like v.fixings), and its routes kept as the stages are: read from the design's own folder of the route cache,
// then from the one the tool's own process writes (board.routes, in that order), and handed back to go in the first
const routeKeeper = keeper(ROUTES_MOST),
  routes = routeKeeper.kept,
  routeFolders = (board?.routes || []).map(fromFolder),
  routeOf = (k) => {
    for (const get of routeFolders) {
      const text = get(k);
      if (text !== undefined) return text;
    }
    return undefined;
  };
let pcb = null,
  mounted = false;
if (board) {
  pcb = await import('@rulecad/pcb');
  if (pcb.routeStore)
    pcb.routeStore({
      get: routeOf,
      put: routeKeeper.put,
    });
}
const engineFor = () => ({
  ...pcb,
  mount: (thread, x, y, o = {}) => {
    mounted = true;
    return pcb.mount(thread, x, y, { sets: context?.sets, ...o });
  },
});
const stdout = process.stdout,
  done = (o) => stdout.write(JSON.stringify(o), () => exit(0));
// stdout carries the result, so what a design prints (console.log, to see a value) goes to stderr, which the tool passes on
console.log = console.info = console.debug = (...a) => console.error(...a);
try {
  const mod = await import(js);
  if (typeof mod.main !== 'function')
    throw Object.assign(new Error('the design has no exported main(v)'), { code: 'design.main' });
  const ops = await shapes.ops(engine || 'jscad'),
    df = designFixings({ ...(context || {}), ops }), // (v.fixings: bound to the project, as the build's own is)
    ds = designShapes(shapes, { printer: context?.printer }); // (v.shapes: its seats said, as the build's own are)
  const { v, read } = watch(
    values,
    {
      shapes: ds.shapes,
      flexures,
      gears,
      motors,
      frames: designFrames(bound?.frames),
      fixings: df.fixings,
      ops,
      ...(pcb ? { pcb: engineFor() } : {}),
    },
    optional,
  );
  const { shapes: made, mechanism } = unpack(await mod.main(v));
  // the files of its project the design imported, as the import hook saw them (after main: it may import as it runs)
  const imports = (await import(IMPORTED)).default;
  const found = {
    read: [...read],
    imports,
    ...(mechanism ? { mechanism } : {}),
    ...(df.used() ? { fixings: df.found() } : {}),
    ...(ds.used() ? { seats: ds.found() } : {}),
    ...(Object.keys(kept).length ? { stages: kept } : {}),
  };
  if (pcb) {
    // a circuit board: its Circuit JSON, for the tool to make the board's solid and files from
    const { board: b, matrix, clone } = made && made.board ? made : { board: made };
    const circuit = await pcb.render(b);
    done({
      parts: [],
      ...found,
      board: { circuit, ...(matrix ? { matrix } : {}), ...(clone ? { source: clone } : {}) },
      ...(mounted ? { mounted } : {}),
      ...(Object.keys(routes).length ? { routes } : {}),
    });
  } else done({ parts: named(made, meta).map(({ geometry, ...p }) => ({ ...p, solid: faces(geometry) })), ...found });
} catch (e) {
  const line = lineOf(e, js);
  done({
    error: {
      message: e?.message || String(e),
      ...(line ? { line } : {}),
      ...(e?.name === 'SyntaxError' ? { syntax: true } : {}),
      code:
        e?.code && typeof e.code === 'string' && !/^ERR_/.test(e.code)
          ? e.code
          : e?.code === 'ERR_ACCESS_DENIED'
            ? 'design.sandbox'
            : 'design.run',
      ...(e?.code === 'ERR_ACCESS_DENIED' && e.resource ? { resource: e.resource } : {}),
    },
  });
}
