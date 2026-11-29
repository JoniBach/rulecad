// The same slotted block on its own: its bridges are the bridge check's, and no layer lies out past 45°.
import { printer, trianglesOf } from './_mesh.mjs';
import { ribbed } from './_overhangs.mjs';
export default () => ({ triangles: trianglesOf(ribbed()), printer });
