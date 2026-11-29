// gears. Input: { a, b, centre?, measure? }, a gear pair's parameters for @rulecad/gears (b.kind 'internal' for a
// ring, 'rack' for a rack). Findings: mesh()'s own (mesh.contact, mesh.tipClearance, mesh.interference, …) as it
// reckons the pair, or with measure: true contact()'s, measured from the drawn teeth.
import { gearModel, internalModel, rackModel, mesh, contact } from '@rulecad/gears';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ a, b, centre, measure }) => {
  const o = centre === undefined ? {} : { centre };
  if (measure) return contact(a, b, o).findings;
  const { kind, ...p } = b,
    B = kind === 'internal' ? internalModel(p) : kind === 'rack' ? rackModel(p) : gearModel(p);
  return mesh(gearModel(a), B, o).findings;
};
