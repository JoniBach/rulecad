// The same chip with its via's slot 0.3 mm wide: over the fab's smallest via hole, with a 0.15 mm ring beside it
export default {
  board: {
    center: { x: 0, y: 0 },
    width: 20,
    height: 20,
    thickness: 1.6,
    track: 0.25,
    join_pads: false,
    parts: [
      {
        name: 'U1',
        x: 0,
        y: 0,
        layer: 'top',
        courtyard: null,
        pads: [
          { pin: 'pin9', smd: true, hint: '9', x: 0, y: 0, w: 3, h: 3 },
          { pin: 'pin9', x: 0, y: 0, hole: 0.3, rect: { w: 1.2, h: 0.6, corner: 0, slot: [0.8, 0.3] } },
        ],
      },
    ],
    nets: {},
  },
};
