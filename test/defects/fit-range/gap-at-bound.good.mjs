// A knob 0.5 µm short of the 0.2 mm its fit wants at least: at its bound, within 1 µm, so it passes.
import { knobOn } from './_parts.mjs';
export default { ...knobOn(0.2 - 0.0000005), min: 0.2, max: 1 };
