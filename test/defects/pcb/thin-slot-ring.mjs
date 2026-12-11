// A 20 mm board with a part whose oval plated pad, 4.6 x 0.8 mm, holds a 4 x 0.6 mm slot: the copper beside the
// slot's long sides is only 0.1 mm wide, under the fab's least ring (JLCPCB: 0.18 mm for plated holes)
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
        pads: [{ pin: '1', x: 0, y: 0, hole: 0.6, rect: { w: 4.6, h: 0.8, slot: [4, 0.6] } }],
      },
    ],
    nets: {},
  },
};
