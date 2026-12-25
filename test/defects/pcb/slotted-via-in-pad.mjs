// A 20 mm board with a chip whose 3 mm centre pad holds a slotted via for the same pin: a 0.8 x 0.1 mm slot in a
// 1.2 x 0.6 mm rectangular pad. A 0.1 mm slot is under the fab's smallest via hole (JLCPCB's is 0.15 mm), but as the
// via is neither round nor in a round pad, the via check read sizes that were not there and passed it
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
          { pin: 'pin9', x: 0, y: 0, hole: 0.1, rect: { w: 1.2, h: 0.6, corner: 0, slot: [0.8, 0.1] } },
        ],
      },
    ],
    nets: {},
  },
};
