// overlap. Input: { a, b }, two solids as faces (each a list of corners, counter-clockwise seen from outside), which
// need not be closed: a face of no thickness may lie among them. Findings: how much the two overlap by cad's own
// measure where no Manifold reads them (overlap() of @rulecad/cad, JSCAD's intersection and what its faces enclose):
// overlap.clash (fail, text "overlap by <mm³> mm³") over the 0.01 mm³ cad check counts, else overlap.none (pass).
import jscad from '@jscad/modeling';
import { overlap } from '@rulecad/cad/assembly';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ a, b }) => {
  const { geom3, poly3 } = jscad.geometries,
    solid = (faces) => geom3.create(faces.map((f) => poly3.create(f)));
  const v = overlap(solid(a), solid(b));
  return [
    v > 0.01
      ? { level: 'fail', code: 'overlap.clash', text: `overlap by ${Number(v.toFixed(3))} mm³` }
      : { level: 'pass', code: 'overlap.none', text: 'no overlap' },
  ];
};
