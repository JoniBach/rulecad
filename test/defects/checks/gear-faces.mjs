// gear-faces. Input: { module, a: { teeth, width, at? }, b: { teeth, width, at? } }, two spur gears drawn by
// @rulecad/gears on parallel axes up z, a at the origin and b at their centre distance along x, each lifted by its
// at (mm, default 0). Findings: mesh.face from meshFaces() of @rulecad/cad, pass when the teeth share 80 % or more of
// the narrower face, warn from 50 %, else fail; its text "faces overlap <overlap> of <narrower> mm".
import { spur, gearModel } from '@rulecad/gears';
import jscad from '@jscad/modeling';
import { meshFaces } from '@rulecad/cad/assembly';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ module, a, b }) => {
  const centre = (module * (a.teeth + b.teeth)) / 2;
  const gear = (g, x) => {
    const z = g.at || 0,
      triangles = jscad.geometries.geom3
        .toPolygons(spur({ module, teeth: g.teeth, width: g.width }))
        .map((p) => p.vertices.map((v) => [v[0] + x, v[1], v[2] + z]));
    return {
      triangles,
      frame: { O: [x, 0, z], X: [1, 0, 0], Y: [0, 1, 0] },
      tip: gearModel({ module, teeth: g.teeth }).tip / 2,
    };
  };
  const r = meshFaces({ module, along: { O: [0, 0, 0], Z: [0, 0, 1] }, a: gear(a, 0), b: gear(b, centre) }),
    n = (x) => String(+x.toFixed(2));
  return [{ level: r.level, code: 'mesh.face', text: `faces overlap ${n(r.overlap)} of ${n(r.narrower)} mm` }];
};
