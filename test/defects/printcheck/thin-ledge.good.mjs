// The same block reaching only 0.3 mm past the wall: a step narrower than a print line, which the perimeter carries.
import { printer } from './_mesh.mjs';
import { ledgeBlock } from './_ledge.mjs';
export default () => ({ triangles: ledgeBlock({ apex: [4.3, 0.3] }), printer });
