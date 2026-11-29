// The same round board with its M3 mounting hole 2 mm inside the rim
import { part, mount, shape } from '@rulecad/pcb';
export default {
  board: {
    outline: shape.circle(30),
    thickness: 1.6,
    track: 0.25,
    parts: [part('R1', '0603', 0, 0)],
    nets: {},
    holes: [mount('M3', 15 - 1.7 - 2, 0)],
  },
};
