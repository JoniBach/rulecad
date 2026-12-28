// What runs in topopt's worker (worker.mjs starts it): bundled with @rulecad/fea by scripts/worker-bundle.mjs into
// dist/worker.mjs, which the package ships; this source is not shipped. Each step is reported only when the page
// asked to hear them.
import { optimise } from './optimise.mjs';
import { serve } from './worker-protocol.mjs';

serve({
  optimise: ([spec, options, steps], progress) =>
    optimise(spec, steps && options && typeof options === 'object' ? { ...options, onStep: progress } : options),
});
