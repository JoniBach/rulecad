// A pusher's thin lip strikes a stop on the frame as it fires, and nothing touches it at any planned step (the
// fixture is shared with packages/flexures/test/lamina-body-shot.test.mjs)
import { shotStopLip } from '../../../packages/flexures/test/shot-stop-lip.mjs';
export default () => shotStopLip({ lip: 0.6 });
