// The same hole in a square pad 2.4 mm across, 0.2 mm off its centre: a 0.5 mm ring on its thin side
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
        pads: [{ pin: '1', x: 0, y: 0, hole: 1, rect: { w: 2.4, h: 2.4, corner: 0, offset: [0.2, 0] } }],
      },
    ],
    nets: {},
  },
};
