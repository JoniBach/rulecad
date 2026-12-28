// The heavy solves in a Web Worker (issue #510), so that a page stays responsive while a part is analysed: they run
// on a thread of their own, from dist/worker.mjs, the package bundled into one module that loads as published, with
// no import map (a worker cannot use the page's). This module imports nothing but the messages it shares with the
// worker, so it loads anywhere; the worker itself needs a browser (or Deno, or Bun). In Node, ./threads spreads one
// solve over several threads instead.
//   const fea = feaWorker();
//   const r = await fea.analyse({ grid: g, density, material, thickness, fixed, loads });   // as analyse() gives it
//   fea.close();
import { connect } from './worker-protocol.mjs';

/** Whether a value is a grid as grid() makes one (whose node() is a function, which a worker cannot be given). */
const isGrid = (/** @type {any} */ g) =>
  !!g && typeof g === 'object' && (g.dim === 2 || g.dim === 3) && Number.isInteger(g.cells);

/**
 * The heavy solves of @rulecad/fea in a Web Worker: each call a promise of what the function of the same name gives.
 * What a call is given is copied to the worker, and so must be plain values, arrays and objects; a grid as grid()
 * makes it is sent as its size and made again there. A backend (code) cannot be sent: the worker solves with the
 * package's own. The worker starts at the first call and answers one call at a time.
 * @param {{ url?: string | URL }} [o] url: the worker's module, if it is served from somewhere else (the package's
 *   dist/worker.mjs, beside this module, by default)
 * @returns {{ analyse: (o: Omit<Parameters<typeof import('./fea.mjs').analyse>[0], 'backend'>) => Promise<ReturnType<typeof import('./fea.mjs').analyse>>,
 *   statics: (model: Parameters<typeof import('./frame.mjs').statics>[0], o?: Parameters<typeof import('./frame.mjs').statics>[1]) => Promise<ReturnType<typeof import('./frame.mjs').statics>>,
 *   buckling: (model: Parameters<typeof import('./frame.mjs').buckling>[0], o?: Parameters<typeof import('./frame.mjs').buckling>[1]) => Promise<ReturnType<typeof import('./frame.mjs').buckling>>,
 *   modes: (model: Parameters<typeof import('./frame.mjs').modes>[0], o?: Parameters<typeof import('./frame.mjs').modes>[1]) => Promise<ReturnType<typeof import('./frame.mjs').modes>>,
 *   sizing: (model: Parameters<typeof import('./frame.mjs').sizing>[0], o?: Parameters<typeof import('./frame.mjs').sizing>[1]) => Promise<ReturnType<typeof import('./frame.mjs').sizing>>,
 *   layout: (problem: Parameters<typeof import('./layout.mjs').layout>[0], o?: Parameters<typeof import('./layout.mjs').layout>[1]) => Promise<ReturnType<typeof import('./layout.mjs').layout>>,
 *   cancel: () => void, close: () => void }}
 *   analyse (from @rulecad/fea), statics, buckling, modes and sizing (from ./frame) and layout (from ./layout), each as
 *   the function of that name; cancel: stops the worker at once, and every call still waiting fails with code
 *   'worker.cancelled' (the next call starts it again); close: the same, when done
 */
export function feaWorker({ url = new URL('./dist/worker.mjs', import.meta.url) } = {}) {
  const worker = connect(url, { name: 'fea' });
  const call =
    (/** @type {string} */ name) =>
    (/** @type {unknown[]} */ ...args) =>
      worker.call(name, args);
  return {
    analyse(o) {
      const g = /** @type {any} */ (o)?.grid;
      if (!isGrid(g)) return worker.call('analyse', [o, null]);
      const size = { nx: g.nx, ny: g.ny, ...(g.dim === 3 ? { nz: g.nz } : {}), h: g.h };
      return worker.call('analyse', [{ ...o, grid: null }, size]);
    },
    statics: call('statics'),
    buckling: call('buckling'),
    modes: call('modes'),
    sizing: call('sizing'),
    layout: call('layout'),
    cancel: worker.cancel,
    close: worker.close,
  };
}
