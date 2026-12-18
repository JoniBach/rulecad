// A wedge pressed into a slot between two thin prongs of the frame pushes them apart, and the right prong onto the
// loose block beside it. The frame check used to sum the wedge's two pushes, all but cancelling across, at their middle
// in the slot, so the prongs were never pushed apart (#806; the fixture is shared with
// packages/flexures/test/lamina-frame-push-loads.test.mjs)
import { wedged } from '../../../packages/flexures/test/frame-push-loads.mjs';
export default () => wedged({ prong: 3, beside: true });
