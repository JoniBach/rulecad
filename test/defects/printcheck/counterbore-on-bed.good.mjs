// The same plate with its counterbore opening upwards: nothing hangs.
import { printer } from './_mesh.mjs';
import { counterbored } from './_overhangs.mjs';
export default () => ({ triangles: counterbored(false), printer });
