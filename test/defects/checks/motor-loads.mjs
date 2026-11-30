// motor-loads. Input: { motor, arm: [length, width, height], out, loads? }, a motor (a @rulecad/motors model name) on a
// horizontal axis turning a printed PLA arm, a box of that size whose near end is `out` mm from the axis, with the
// assembly's declared "loads" if any (a { "mass", "at": [x, y, z] } on the arm, in its frame). Findings: the motor
// checks of @rulecad/cad as an assembly's check gives them (lib/motors.mjs motorChecks, then motor.accel from
// lib/loads.mjs): motor.torque, motor.holds, motor.speed and motor.accel, each with its level and text.
import jscad from '@jscad/modeling';
import { motorModel } from '@rulecad/motors';
import { placeItems, jointValues, mul } from '@rulecad/model-link';
import { motorChecks, carriedMasses } from '../../../packages/cad/lib/motors.mjs';
import { accelChecks } from '../../../packages/cad/lib/loads.mjs';

// the axis along +y: a frame whose z is the world's y
const AXIS = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0];
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ motor, arm: [L, w, h], out = 12, loads = [] }) => {
  const box = jscad.primitives.cuboid({ size: [L, w, h], center: [L / 2 + out, 0, 0] }),
    triangles = jscad.geometries.geom3.toPolygons(box).flatMap((p) => {
      const v = p.vertices;
      return v.slice(2).map((_, k) => [v[0], v[k + 1], v[k + 2]].map((q) => [...q]));
    });
  const model = motorModel(motor),
    motion = {
      items: [['m', ...AXIS], ['arm']],
      joints: [{ id: 'j', type: 'revolute', parent: -1, child: 1, a: AXIS, b: I, dofs: [[-180, 180, 0]] }],
      drives: [{ item: 0, id: 'm', model, spec: { model: motor, drives: 'j' }, joint: 'j' }],
      loads: loads.map((l) => ({
        mass: l.mass,
        item: 1,
        frame: [1, 0, 0, l.at[0], 0, 1, 0, l.at[1], 0, 0, 1, l.at[2]],
      })),
      gravity: [0, 0, -1],
      meshes: [],
    };
  const s = { motion, a: {}, parts: [{ item: 'arm', triangles }], objects: [], fits: [], fastened: [], project: null },
    helpers = { placeItems, jointValues, mul },
    found = [],
    f = (level, text, card, extra = {}) => found.push({ level, code: extra.code, text });
  motorChecks(s, f, helpers, 'pla');
  accelChecks(s, f, helpers, carriedMasses(s, placeItems(motion, jointValues(motion)), 'pla'));
  return found.filter((x) => /^motor\.(torque|holds|speed|accel)$/.test(x.code));
};
