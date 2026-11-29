// A plate with an M3 counterbore opening on the bed: the 1.45 mm ring round the hole is held at its outside only.
import { printer } from './_mesh.mjs';
import { counterbored } from './_overhangs.mjs';
export default () => ({ triangles: counterbored(true), printer });
