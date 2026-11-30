// The same ball joint with its three values: it opens
import { tet } from './_model.mjs';
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const turn = [-30, 30, 0];
const joint = { id: 'wrist', type: 'ball', parent: -1, child: 0, a: I, b: I, dofs: [turn, turn, turn] };
export default {
  model: { ...tet('wrist'), motion: { items: [['hand']], joints: [joint], part: [0] } },
};
