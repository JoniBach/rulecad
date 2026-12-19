// A block whose upper half reaches 0.5 mm past the wall under it in a low triangle 10 mm long, the ledge's underside
// one triangle: the points spread over it read it 0.385 mm wide, under a print line, and it went unreported (#856).
import { printer } from './_mesh.mjs';
import { ledgeBlock } from './_ledge.mjs';
export default () => ({ triangles: ledgeBlock(), printer });
