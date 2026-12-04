// The same body with a point of 60°: its thin end reaches 1.5 mm, one and a half times its width, so it is stout
import { leafSpec, point } from '../../../packages/flexures/test/leaf-tip.mjs';
export default () => leafSpec({ tip: [point(60)] });
