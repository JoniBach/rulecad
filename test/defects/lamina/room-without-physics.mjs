// With the physics off, a block of the frame 0.75 mm above the middle of a leaf that bends up into it
import { leafSpec, rect } from '../../../packages/flexures/test/leaf-tip.mjs';
export default () => leafSpec({ ground: [rect(12, 0.75, 20, 3.9)] });
