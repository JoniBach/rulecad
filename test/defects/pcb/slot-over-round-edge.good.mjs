// The same slotted pad 1 mm further in: its slot ends 0.7 mm inside the rim, its copper 0.4 mm inside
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
        y: 12.3,
        layer: 'top',
        courtyard: null,
        pads: [{ pin: '1', x: 0, y: 0, hole: 1, outer: 1.6, rect: { w: 1.6, h: 4.6, slot: [1, 4] } }],
      },
    ],
    nets: {},
  },
};
