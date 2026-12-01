// The same leaf driven 1.5 mm, the solver given its usual iterations: every step settles
import { leafSpec } from '../../../packages/flexures/test/leaf-tip.mjs';
export default () => leafSpec({ physics: { steps: 6 }, travel: 1.5, stop: false });
