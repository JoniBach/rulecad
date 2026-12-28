// Round cutters drawn as one closed solid from their outline, face by face, rather than as a union of overlapping
// pieces: a union in JSCAD leaves seams (T-junctions) that Manifold refuses and printcheck misreads. Both draw a
// cutter going down from z = 0 along its axis, from rings [radius, z] in order from the mouth (z above 0, outside the
// face) inwards; two rings at one z make a flat step.
//   lathe(rings, n, phase)   turned about z: n flat faces round (the cutter of a hole going up or down)
//   teardrop(rings, up, n)   every section a teardrop: a circle with a 45° pointed roof on the up side ([1, 0], [0, 1]
//     …, which way +z of the part lies in the drawing), so a hole across a part prints with no support
import jscad from '@jscad/modeling';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3), as @jscad/modeling's types name it
 */

const { geom3, poly3 } = jscad.geometries;

// A tube down through the sections (each a loop of corners anticlockwise seen from above, the same count and in step),
// closed by a face at each end; every face anticlockwise seen from outside
function tube(sections) {
  const n = sections[0].length,
    polys = [sections[0]];
  for (let k = 0; k < sections.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      polys.push([sections[k][i], sections[k + 1][i], sections[k + 1][j], sections[k][j]]);
    }
  polys.push([...sections.at(-1)].reverse());
  return geom3.create(polys.map((p) => poly3.create(p)));
}
// the rings with any given twice in a row taken out
const distinct = (rings) =>
  rings.filter((p, i) => i === 0 || Math.abs(p[0] - rings[i - 1][0]) > 1e-9 || Math.abs(p[1] - rings[i - 1][1]) > 1e-9);

/**
 * A round cutter turned about z from its rings, n flat faces round. @param {number[][]} rings [radius, z] from the
 * mouth inwards, z falling @param {number} n @param {number} [phase] the first corner's angle (radians)
 * @returns {Solid} a JSCAD geom3
 */
export function lathe(rings, n, phase = 0) {
  return tube(
    distinct(rings).map(([r, z]) =>
      Array.from({ length: n }, (_, i) => {
        const a = phase + (2 * Math.PI * i) / n;
        return [r * Math.cos(a), r * Math.sin(a), z];
      }),
    ),
  );
}

/**
 * A round cutter lying across a part, from its rings: every section a teardrop, its roof's point at r√2 on the up
 * side, so the roof rises at 45°. n steps round the 270° of circle below the roof (three quarters of a whole circle's
 * count gives the same corners as that circle).
 * @param {number[][]} rings [radius, z] from the mouth inwards, z falling @param {number[]} up @param {number} n
 * @returns {Solid} a JSCAD geom3
 */
export function teardrop(rings, up, n) {
  const turn = Math.atan2(up[1], up[0]);
  return tube(
    distinct(rings).map(([r, z]) => [
      [r * Math.SQRT2 * Math.cos(turn), r * Math.SQRT2 * Math.sin(turn), z],
      ...Array.from({ length: n + 1 }, (_, i) => {
        const t = turn + Math.PI / 4 + (1.5 * Math.PI * i) / n;
        return [r * Math.cos(t), r * Math.sin(t), z];
      }),
    ]),
  );
}
