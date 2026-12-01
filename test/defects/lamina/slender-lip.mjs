// A tip body with a hook lip 1 mm thick and 8 mm long hanging from it: under 9 mm², but slender, so a free end
import { leafSpec, rect } from '../../../packages/flexures/test/leaf-tip.mjs';
export default () => leafSpec({ tip: [rect(36, -10, 37, -2)] });
