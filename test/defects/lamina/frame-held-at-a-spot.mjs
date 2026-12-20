// A frame held only by a 0.3 mm square at its back corner, 65 mm long: it turns about that spot under the leaf's pull,
// and how far it bends is a figure of the spot, not of the frame (#859)
import { leafFrame, spot } from '../../../packages/flexures/test/frame-held-spot.mjs';
export default () => leafFrame({ grip: spot() });
