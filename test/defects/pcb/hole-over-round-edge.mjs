// A 30 mm round board with an M3 mounting hole (3.4 mm) centred 0.5 mm inside its rim: 1.2 mm of the hole is past the
// edge, where the fab would mill a notch
import { part, mount, shape } from '@rulecad/pcb';
export default {
  board: {
    outline: shape.circle(30),
    thickness: 1.6,
    track: 0.25,
    parts: [part('R1', '0603', 0, 0)],
    nets: {},
    holes: [mount('M3', 14.5, 0)],
  },
};
