// The print check in a Web Worker (issue #510), so that a page stays responsive while a large model is checked: the
// check runs on a thread of its own, from dist/worker.mjs, the package's print check bundled into one module that
// loads as published, with no import map (a worker cannot use the page's). This module imports nothing but the
// messages it shares with the worker, so it loads anywhere; the worker itself needs a browser (or Deno, or Bun).
//   const pc = printcheckWorker();
//   const findings = await pc.check(faces, printer);   // as check(faces, printer) gives them
//   pc.close();
import { connect, packFaces, handOver } from './worker-protocol.mjs';

/** @typedef {[number, number, number]} Point a corner in mm, Z up */
/** @typedef {Point[]} Face a polygon: three or more corners, counter-clockwise seen from outside */
/**
 * @typedef {import('./printcheck.mjs').Printer} Printer
 */
/**
 * @typedef {import('./printcheck.mjs').Finding} Finding
 */

/**
 * The print check in a Web Worker: each call a promise of what check() gives, the model handed to the worker as one
 * typed array rather than copied corner by corner. The worker starts at the first call and answers one call at a time.
 * @param {{ url?: string | URL }} [o] url: the worker's module, if it is served from somewhere else (the package's
 *   dist/worker.mjs, beside this module, by default)
 * @returns {{ check: (polys: Face[] | Float32Array | Float64Array, printer: Printer, options?: { eps?: number,
 *   parts?: { triangles: Face[], role?: 'part' | 'support' }[], slice?: boolean }) => Promise<Finding[]>,
 *   cancel: () => void, close: () => void }}
 *   check: as check() in @rulecad/printcheck, the faces as a list or as a typed array of triangles (x, y, z of each
 *   corner, nine numbers a triangle, as an STL reader gives them); cancel: stops the worker at once, and every check
 *   still waiting fails with code 'worker.cancelled' (the next check starts it again); close: the same, when done
 */
export function printcheckWorker({ url = new URL('./dist/worker.mjs', import.meta.url) } = {}) {
  const worker = connect(url, { name: 'printcheck' });
  return {
    check(polys, printer, options = {}) {
      const model = packFaces(polys),
        parts = Array.isArray(options?.parts)
          ? options.parts.map((p) => (p && typeof p === 'object' ? { ...p, triangles: packFaces(p.triangles) } : p))
          : null;
      return worker.call('check', [model, printer, parts ? { ...options, parts } : options], {
        transfer: handOver(model, ...(parts ?? []).flatMap((p) => (p && typeof p === 'object' ? [p.triangles] : []))),
      });
    },
    cancel: worker.cancel,
    close: worker.close,
  };
}
