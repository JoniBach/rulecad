// What runs in fea's worker (worker.mjs starts it): bundled by scripts/worker-bundle.mjs into dist/worker.mjs, which
// the package ships; this source is not shipped. A grid comes as its size (grid() makes it again here).
import { analyse, grid } from './fea.mjs';
import { statics, buckling, modes, sizing } from './frame.mjs';
import { layout } from './layout.mjs';
import { serve } from './worker-protocol.mjs';

serve({
  analyse: ([o, size]) => analyse(size ? { ...o, grid: grid(size) } : o),
  statics: (args) => statics(...args),
  buckling: (args) => buckling(...args),
  modes: (args) => modes(...args),
  sizing: (args) => sizing(...args),
  layout: (args) => layout(...args),
});
