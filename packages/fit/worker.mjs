// The fit checks in a Web Worker (issue #510), so that a page stays responsive while two large meshes are measured:
// they run on a thread of their own, from dist/worker.mjs, the package bundled with what it imports into one module
// that loads as published, with no import map (a worker cannot use the page's). This module imports nothing but the
// messages it shares with the worker, so it loads anywhere; the worker itself needs a browser (or Deno, or Bun).
//   const fits = fitWorker();
//   const gap = await fits.closest(lid, box);   // as closest(lid, box) gives it
//   fits.close();
import { connect, packFaces, handOver } from './worker-protocol.mjs';

/** @typedef {[number, number, number]} Point a corner in mm, Z up */
/** @typedef {Point[]} Face a polygon: three or more corners, counter-clockwise seen from outside */
/** @typedef {Face[] | Float32Array | Float64Array} Mesh faces, or a typed array of triangles (nine numbers each) */

/**
 * The fit checks in a Web Worker: each call a promise of what the function of the same name gives, the meshes handed
 * to the worker as typed arrays rather than copied corner by corner. The worker starts at the first call and answers
 * one call at a time.
 * @param {{ url?: string | URL }} [o] url: the worker's module, if it is served from somewhere else (the package's
 *   dist/worker.mjs, beside this module, by default)
 * @returns {{ closest: (polysA: Mesh, polysB: Mesh, reach?: number) => Promise<number>,
 *   closestAt: (polysA: Mesh, polysB: Mesh, reach?: number) => Promise<{ gap: number, at: Point | null, overlap?: true }>,
 *   overlapAt: (polysA: Mesh, polysB: Mesh) => Promise<Point | null>, cancel: () => void, close: () => void }}
 *   closest, closestAt and overlapAt: as in @rulecad/fit, each mesh as a list of faces or as a typed array of
 *   triangles (x, y, z of each corner, nine numbers a triangle, as an STL reader gives them); cancel: stops the worker
 *   at once, and every call still waiting fails with code 'worker.cancelled' (the next call starts it again); close:
 *   the same, when done
 */
export function fitWorker({ url = new URL('./dist/worker.mjs', import.meta.url) } = {}) {
  const worker = connect(url, { name: 'fit' });
  const pair = (/** @type {string} */ call, /** @type {unknown} */ a, /** @type {unknown} */ b, ...rest) => {
    const A = packFaces(a),
      B = packFaces(b);
    return worker.call(call, [A, B, ...rest], { transfer: handOver(A, B) });
  };
  return {
    closest: (a, b, ...reach) => pair('closest', a, b, ...reach),
    closestAt: (a, b, ...reach) => pair('closestAt', a, b, ...reach),
    overlapAt: (a, b) => pair('overlapAt', a, b),
    cancel: worker.cancel,
    close: worker.close,
  };
}
