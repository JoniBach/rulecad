// The same slotted pad with a slot 4 mm long and 0.6 mm wide: wide enough for the fab to drill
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
        pads: [{ pin: '1', x: 0, y: 0, hole: 0.6, outer: 1.2, rect: { w: 4.6, h: 1.2, slot: [4, 0.6] } }],
      },
    ],
    nets: {},
  },
};
