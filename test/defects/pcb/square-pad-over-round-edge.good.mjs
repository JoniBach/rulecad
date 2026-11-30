// The same square pad 1 mm further in along the 45 degree line: its outer corner 0.5 mm inside the rim
import { shape } from '@rulecad/pcb';
const at = 14.5 / Math.SQRT2 - 2;
export default {
  board: {
    outline: shape.circle(30),
    thickness: 1.6,
    track: 0.25,
    parts: [
      {
        name: 'P1',
        x: at,
        y: at,
        layer: 'top',
        courtyard: null,
        pads: [{ pin: '1', smd: true, hint: '1', x: 0, y: 0, w: 4, h: 4 }],
      },
    ],
    nets: {},
  },
};
