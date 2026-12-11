// A disc strikes a stop on the frame between two of the shot's frames and bends it into the disc waiting on it (the
// fixture is shared with packages/flexures/test/lamina-frame-shot-blows.test.mjs)
import { shotStopArm } from '../../../packages/flexures/test/shot-stop-arm.mjs';
export default () => shotStopArm({ arm: 2 });
