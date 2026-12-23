// joint-loads. Input: { arm: [length, width, height], out, loads? }, a printed PLA arm, a box of that size whose near
// end is `out` mm from a vertical axis it swings round, the joint held by one 6800 ball bearing (10 mm bore, 19 mm
// outside, 925 N static), under gravity down; with the assembly's declared "loads" if any (a { "mass", "at": [x, y, z] }
// on the arm, in its frame). Findings: joint.moment, what the bearing takes, as an assembly's check gives it (the load
// checks of lib/loads.mjs, which read the one list of masses lib/carried.mjs pointMasses makes).
import jscad from '@jscad/modeling';
import { placeItems, jointValues } from '@rulecad/model-link';
import { mul } from '@rulecad/model-link/matrix';
import { loadChecks } from '../../../packages/cad/lib/loads.mjs';

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ arm: [L, w, h], out = 12, loads = [] }) => {
  const box = jscad.primitives.cuboid({ size: [L, w, h], center: [L / 2 + out, 0, 0] }),
    triangles = jscad.geometries.geom3.toPolygons(box).flatMap((p) => {
      const v = p.vertices;
      return v.slice(2).map((_, k) => [v[0], v[k + 1], v[k + 2]].map((q) => [...q]));
    });
  const motion = {
    items: [['b1', ...I], ['arm']],
    joints: [{ id: 'j', type: 'revolute', parent: -1, child: 1, a: I, b: I, dofs: [[-180, 180, 0]] }],
    drives: [],
    loads: loads.map((l) => ({
      mass: l.mass,
      item: 1,
      frame: [1, 0, 0, l.at[0], 0, 1, 0, l.at[1], 0, 0, 1, l.at[2]],
    })),
    gravity: [0, 0, -1],
    meshes: [],
  };
  const s = {
      motion,
      a: { gravity: [0, 0, -1], joints: [{ id: 'j', support: { bearings: ['b1'] } }] },
      parts: [{ item: 'arm', triangles }],
      objects: [
        {
          id: 'b1',
          bought: { part: 'bearing' },
          built: { values: { bore: 10, outer_diameter: 19, static_rating: 925 } },
        },
      ],
      fits: [],
      fastened: [],
      project: null,
    },
    found = [],
    f = (level, text, card, extra = {}) => found.push({ level, code: extra.code, text });
  loadChecks(s, f, { placeItems, jointValues, mul });
  return found.filter((x) => x.code === 'joint.moment');
};
