// A 20 mm board with a part whose plated pad has a slot 4 mm long along x and only 0.1 mm wide: too narrow for the fab
// to drill (JLCPCB's least is 0.15 mm), though the slot's length along x is well over it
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
        pads: [{ pin: '1', x: 0, y: 0, hole: 0.6, outer: 1.2, rect: { w: 4.6, h: 1.2, slot: [4, 0.1] } }],
      },
    ],
    nets: {},
  },
};
