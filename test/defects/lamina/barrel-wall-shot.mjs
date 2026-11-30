// A disc pressing open the wall of its barrel during the shot pushes the wall onto the pusher's arm beside it, though
// nothing touches the wall at any planned step (the fixture is shared with
// packages/flexures/test/lamina-frame-shot.test.mjs)
import { barrelWallShot } from '../../../packages/flexures/test/barrel-wall-shot.mjs';
export default () => barrelWallShot();
