// A 30 mm leaf driven 11 mm with the solver allowed two Newton iterations a step: its steps can't settle
import { leafSpec } from '../../../packages/flexures/test/leaf-tip.mjs';
export default () => leafSpec({ physics: { steps: 6, iterations: 2 }, travel: 11, stop: false });
