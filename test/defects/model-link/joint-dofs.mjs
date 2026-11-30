// A ball joint with one value where it takes three: refused, as it always was, but the message must say which field
// is wrong (it used to say only "broken motion")
import { tet } from './_model.mjs';
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const joint = { id: 'wrist', type: 'ball', parent: -1, child: 0, a: I, b: I, dofs: [[-30, 30, 0]] };
export default {
  model: { ...tet('wrist'), motion: { items: [['hand']], joints: [joint], part: [0] } },
};
