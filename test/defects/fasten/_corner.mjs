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

// Beside the corner, a second post z2 in 2020 with y2 joined blind to it, and a rail w2 laid across the far side of z2
// over the hole the key goes in by: w2 is none of the screw's parts, so it may go on after the screw (issue #640)
export const withRail = (c) => {
  const a = c.files['projects/frame/assemblies/corner.json'],
    beam = { profile: '2020-misumi-hfs5' };
  a.items.push(
    { id: 'z2', beam, from: [510, 10, 0], to: [510, 10, 200] },
    { id: 'y2', beam, from: [510, 20, 10], to: [510, 220, 10] },
    { id: 'w2', beam, from: [470, -20, 10], to: [550, -20, 10] },
  );
  a.joins.push({ kind: 'blind', a: 'y2.a', b: 'z2.top@10' });
  return c;
};
