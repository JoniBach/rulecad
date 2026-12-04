// A knob pressed 1 mm into a block, against a press fit of 0.05 mm (min -0.05): a hundred times deeper than it allows.
// Before the fix any negative min passed any overlap, as the overlap was a volume and never held to min.
import { knobOn } from './_parts.mjs';
export default { ...knobOn(-1), min: -0.05, max: 0.1 };
