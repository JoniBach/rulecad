// Topology optimisation in a Web Worker (issue #510), so that a page stays responsive through a run that takes
// seconds or minutes, hears each step as it goes, and can stop it: it runs on a thread of its own, from
// dist/worker.mjs, the package bundled with @rulecad/fea into one module that loads as published, with no import map
// (a worker cannot use the page's). This module imports nothing but the messages it shares with the worker, so it
// loads anywhere; the worker itself needs a browser (or Deno, or Bun).
//   const opt = topoptWorker();
//   const result = await opt.optimise(spec, { onStep: (s) => draw(s.density) });   // as optimise() gives it
//   opt.cancel();   // stops a run part way: its promise fails with code 'worker.cancelled'
import { connect } from './worker-protocol.mjs';

/**
 * @typedef {import('./regions.mjs').Spec} Spec
 */
/** @typedef {{ step: number, steps: number, compliance: number, change: number, beta: number, density: Float64Array }} Step */

/**
 * Topology optimisation in a Web Worker: optimise() as a promise of what it gives, with each step reported to onStep
 * as it is made (a copy of the step's densities with it), and a run that can be stopped part way. The spec is copied
 * to the worker, and so must be plain values, arrays and objects, as discretise() gives it; a backend (code) cannot be
 * sent: the worker solves with @rulecad/fea's own. The worker starts at the first run and makes one run at a time.
 * @param {{ url?: string | URL }} [o] url: the worker's module, if it is served from somewhere else (the package's
 *   dist/worker.mjs, beside this module, by default)
 * @returns {{ optimise: (spec: Spec, options?: { onStep?: (s: Step) => void, method?: 'direct' | 'cg' | 'mg',
 *   tol?: number, move?: number }) => Promise<ReturnType<typeof import('./optimise.mjs').optimise>>,
 *   cancel: () => void, close: () => void }}
 *   optimise: as in @rulecad/topopt; cancel: stops the worker at once, a run and all, and every run still waiting fails
 *   with code 'worker.cancelled' (the next run starts it again); close: the same, when done
 */
export function topoptWorker({ url = new URL('./dist/worker.mjs', import.meta.url) } = {}) {
  const worker = connect(url, { name: 'topopt' });
  return {
    optimise(spec, options = {}) {
      const { onStep, ...rest } = options && typeof options === 'object' ? options : /** @type {any} */ ({});
      const given = options && typeof options === 'object' ? rest : options;
      return worker.call('optimise', [spec, given, typeof onStep === 'function'], {
        ...(typeof onStep === 'function' ? { onProgress: onStep } : {}),
      });
    },
    cancel: worker.cancel,
    close: worker.close,
  };
}
