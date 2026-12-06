// One corner of a box frame joined blind, in the profile given (issue #640): a post z1 with x1 and y1 butting against
// two of its faces, each held by an M3 or M5 button screw whose head sits in z1's slot. `w` is the profile's width.
export const corner = (profile, w) => {
  const h = w / 2,
    beam = { profile };
  return {
    ref: 'frame/corner',
    files: {
      'projects/frame/project.json': { name: 'frame', title: 'A corner', material: 'PLA', objects: [] },
      'projects/frame/assemblies/corner.json': {
        title: 'Corner',
        kind: 'fit',
        items: [
          { id: 'z1', beam, from: [h, h, 0], to: [h, h, 200] },
          { id: 'x1', beam, from: [w, h, h], to: [w + 200, h, h] },
          { id: 'y1', beam, from: [h, w, h], to: [h, w + 200, h] },
        ],
        joins: [
          { kind: 'blind', a: 'x1.a', b: `z1.back@${h}` },
          { kind: 'blind', a: 'y1.a', b: `z1.top@${h}` },
        ],
      },
    },
  };
};
