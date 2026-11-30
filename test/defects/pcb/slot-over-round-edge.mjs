// A 30 mm round board with a part whose plated pad has a 1 x 4 mm slot running towards the rim, centred 13.3 mm out:
// the slot's end is 0.3 mm past the edge, where the fab would cut through the hole, though a circle as wide as the
// slot (1 mm) at its centre would be inside
import { shape } from '@rulecad/pcb';
export default {
  board: {
    outline: shape.circle(30),
    thickness: 1.6,
    track: 0.25,
    parts: [
      {
        name: 'J1',
        x: 0,
        y: 13.3,
        layer: 'top',
        courtyard: null,
        pads: [{ pin: '1', x: 0, y: 0, hole: 1, outer: 1.6, rect: { w: 1.6, h: 4.6, slot: [1, 4] } }],
      },
    ],
    nets: {},
  },
};
