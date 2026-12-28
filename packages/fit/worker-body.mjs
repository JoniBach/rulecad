// What runs in the fit checks' worker (worker.mjs starts it): bundled by scripts/worker-bundle.mjs into
// dist/worker.mjs, which the package ships; this source is not shipped.
import { closest, closestAt, overlapAt } from './fit.mjs';
import { serve, unpackFaces } from './worker-protocol.mjs';

serve({
  closest: ([a, b, ...rest]) => closest(unpackFaces(a), unpackFaces(b), ...rest),
  closestAt: ([a, b, ...rest]) => closestAt(unpackFaces(a), unpackFaces(b), ...rest),
  overlapAt: ([a, b]) => overlapAt(unpackFaces(a), unpackFaces(b)),
});
