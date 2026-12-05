// The same knob pressed 0.04 mm into the block: within the 0.05 mm its press fit allows.
import { knobOn } from './_parts.mjs';
export default { ...knobOn(-0.04), min: -0.05, max: 0.1 };
