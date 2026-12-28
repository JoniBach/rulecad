// The sandbox's runner: reads { js, values, meta } on stdin, runs the design's main(values), and writes its parts'
// faces (and the rules it read) as JSON on stdout. Started by sandbox.mjs, under Node's permission model.
// A board design (board set) gets v.pcb, the board engine, and what it hands back is built into Circuit JSON here:
// the reply carries that circuit (and the matrix, and a cloned board's source) in place of parts, and the tool makes
// the board's solid from it. Routes the autorouter found are read from the tool's route cache and handed back.
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import fs from 'node:fs';
import * as shapes from '@rulecad/shapes';
import * as flexures from '@rulecad/flexures';
import * as gears from '@rulecad/gears';
import * as motors from '@rulecad/motors';
import { designFrames } from './frames.mjs';
import { designFixings } from './fixings.mjs';
import { designShapes } from './designshapes.mjs';
import { named, faces, unpack, watch } from './parts.mjs';
import { lineOf } from './errors.mjs';
import { keeper, keptText, STAGES_MOST, ROUTES_MOST } from './kept.mjs';
import { IMPORTED } from './sandbox-hooks.mjs';
import { shutLoader, shutProcess, shutStreams, shutWebClient, writeAll } from './sandbox-lock.mjs';

shutWebClient(); // (first: touching Headers and the like makes an agent that connects anywhere: sandbox-lock.mjs)
for (const k of ['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest', 'Request', 'Response']) delete globalThis[k];
// and the ways round the import hook that process itself offers: Node's own modules by name, its internals, other
// processes, files (sandbox-lock.mjs; sandbox.mjs's header says what this does and doesn't promise)
const exit = process.exit.bind(process);
shutProcess();
shutStreams(); // (the request is read, and the reply written, by file descriptor: sandbox-lock.mjs says why)
const { js, values, meta, engine, optional, stages, bound, board } = JSON.parse(fs.readFileSync(0, 'utf8')),
  context = bound?.fixings;
// A lamina's slow stages: read from the tool's cache (the workspace is readable), and what this run makes handed back
// with the parts for the tool to write (this process can't), up to the cap the tool takes (kept.mjs: past it, a stage
// is used but not kept)
const stageKeeper = keeper(STAGES_MOST),
  kept = stageKeeper.kept; // (what this run made of them)
// A file of a cache folder, read only where it really is in that folder, and only one the tool vouched for as the user's
// own (kept.mjs keptText, by the hash of its text: the tool checked each file's keyed line before it started this
// process, which never sees the key). A cloned workspace may hold its own .cache/: a file there made elsewhere would
// pass a mechanism that fails, and one that is a link to a file elsewhere (a key in the user's home folder) would be
// read, under the permission model, which follows links, and handed to the design. Either is a miss: the stage is made
// afresh. The folder itself the tool hands over only where its real path is inside the workspace (sandbox.mjs
// ownFolder), so here a key must name a file directly in it (no folder in the key) that is not itself a link. (Not by
// real path: the native one spells a Windows folder by its long name where the permission model was given its short
// one, and refuses the read; Node's own is refused the lstat of /var on macOS.)
const fromFolder =
  ({ dir, heads } = {}) =>
  (k) =>
    keptText(dir, k, heads);
if (stages)
  flexures.laminaCache({
    salt: stages.salt,
    get: fromFolder(stages),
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
// The WASM the packages a design may use load, loaded now, before the design runs (issue #779). Each is built by
// Emscripten, whose loader asks an object for its options (where its .wasm file is, among them), and reads that file
// with Node's own fs, which no import hook sees: a design that changed what the loader asks (Object.prototype, URL,
// String.prototype, WebAssembly.instantiate: everything it shares with the packages) before the first load could make
// it read another file the sandbox may read, and see its bytes. Loaded here, each is kept and never read again, so a
// design has nothing left to redirect. manifold-3d, for @rulecad/shapes' ops('manifold') and @rulecad/flexures' plane
// (each its own, through the copy the import hook hands a design: sandbox-hooks.mjs homes); the copper pour solver's,
// for a board. (Where one isn't installed, the design can't load it either.) The plane is flexures' own module, beside
// its entry (not public: flexures loads it the first time a mechanism asks), and in the build's key with its code.
await Promise.allSettled([
  shapes.ops('manifold'),
  import(new URL('plane.mjs', import.meta.resolve('@rulecad/flexures')).href).then((plane) => plane.ready()),
  ...(pcb?.planesReady ? [pcb.planesReady()] : []),
]);
// v.pcb.mountHole reads the workspace's thread sets (mount, its old name kept for one release, the same)
const engineFor = () => {
  const boundHole = (thread, x, y, o = {}) => {
    mounted = true;
    return pcb.mountHole(thread, x, y, { sets: context?.sets, ...o });
  };
  return { ...pcb, mountHole: boundHole, mount: boundHole };
};
// stdout carries the result, so what a design prints (console.log, to see a value) goes to stderr (shutStreams), which
// the tool passes on
const done = (o) => {
  writeAll(1, JSON.stringify(o));
  exit(0);
};
// A design that failed: its error, as the reply (or, where what it threw can't even be read, that it failed)
const failed = (e) => {
  let error;
  try {
    error = errorOf(e);
  } catch {
    error = {
      message: 'the design failed with something that is not an error and could not be read',
      code: 'design.run',
    };
  }
  done({ error });
};
const errorOf = (e) => {
  const line = lineOf(e, js);
  return {
    message: String(e?.message || String(e)), // (a string, whatever the design made its message)
    ...(line ? { line } : {}),
    ...(e?.name === 'SyntaxError' ? { syntax: true } : {}),
    code:
      e?.code && typeof e.code === 'string' && !/^ERR_/.test(e.code)
        ? e.code
        : e?.code === 'ERR_ACCESS_DENIED'
          ? 'design.sandbox'
          : 'design.run',
    ...(e?.code === 'ERR_ACCESS_DENIED' && e.resource ? { resource: String(e.resource) } : {}),
  };
};
// An error the design throws where main doesn't return it (from a timer, or a promise it didn't wait for) is its error
// too, replied and ended by process.exit, which shutProcess keeps. Left to Node, the process would end by Node's own
// ending for an uncaught error, which can wait for ever just as process.exit's can (nodejs/node#64274, issue #798), and
// the command would wait the design's whole time limit for a process that had nothing more to say
process.on('uncaughtException', failed);
try {
  shutLoader(process.env.CAD_SANDBOX_PROJECT); // (the CommonJS loader: no design reaches Node's own modules by it)
  const mod = await import(js);
  if (typeof mod.main !== 'function')
    throw Object.assign(new Error('the design has no exported main(v)'), { code: 'design.main' });
  const ops = await shapes.ops(engine || 'jscad'),
    df = designFixings({ ...(context || {}), ops }, flexures), // (v.fixings: bound to the project, as the build's own is)
    ds = designShapes(shapes, { printer: context?.printer }); // (v.shapes: its seats said, as the build's own are)
  const { v, read } = watch(
    values,
    {
      shapes: ds.shapes,
      flexures: df.flexures, // (its snapPin recorded, as v.fixings' is)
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
    ...(df.pins().length ? { pins: df.pins() } : {}),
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
  failed(e);
}
