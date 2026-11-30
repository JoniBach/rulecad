// A 30 mm round board with a 4 mm square surface pad on its 45 degree line, its outer corner 15.5 mm out: the corner
// is 0.5 mm past the rim, where the fab would cut through the copper, though the pad's centre is well inside
import { shape } from '@rulecad/pcb';
const at = 15.5 / Math.SQRT2 - 2;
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
