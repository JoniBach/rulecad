// A 20 mm board with a part whose square plated pad, 2 mm across, holds a 1 mm hole set 0.4 mm off its centre:
// a 0.9 mm ring on one side and only 0.1 mm on the other, under the fab's least ring
export default {
  board: {
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    parts: [
      {
        name: 'J1',
        x: 0,
        y: 0,
        layer: 'top',
        courtyard: null,
        pads: [{ pin: '1', x: 0, y: 0, hole: 1, rect: { w: 2, h: 2, corner: 0, offset: [0.4, 0] } }],
      },
    ],
    nets: {},
  },
};
