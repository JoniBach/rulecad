// A tip body with a point of 30° hanging from it: its thin end reaches 4.3 mm out of the thick of the body, over three
// times its width there, so it is a free end though it is under 9 mm²
import { leafSpec, point } from '../../../packages/flexures/test/leaf-tip.mjs';
export default () => leafSpec({ tip: [point(30)] });
