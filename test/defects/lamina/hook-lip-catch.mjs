// A catch whose 0.6 mm hook lip is pushed past where it yields as it rides over a bump on the frame, though the
// physics moves the catch as one rigid piece (the fixture is shared with
// packages/flexures/test/lamina-body-stress.test.mjs)
import { hookLipCatch } from '../../../packages/flexures/test/hook-lip-catch.mjs';
export default () => hookLipCatch({ lip: 0.6 });
