// What runs in the print check's worker (worker.mjs starts it): bundled by scripts/worker-bundle.mjs into
// dist/worker.mjs, which the package ships; this source is not shipped.
import { check } from './printcheck.mjs';
import { serve, unpackFaces } from './worker-protocol.mjs';

serve({
  check: ([model, printer, options]) => {
    const parts = Array.isArray(options?.parts)
      ? options.parts.map((p) => (p && typeof p === 'object' ? { ...p, triangles: unpackFaces(p.triangles) } : p))
      : null;
    return check(unpackFaces(model), printer, parts ? { ...options, parts } : options);
  },
});
