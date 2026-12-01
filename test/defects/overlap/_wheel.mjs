// Shared by the overlap cases: a wheel with a film across its bore, and a shaft in the bore.
import jscad from '@jscad/modeling';

const { cylinder } = jscad.primitives,
  faces = (g) => jscad.geometries.geom3.toPolygons(g).map((p) => p.vertices.map((v) => [...v]));
/** A drum 18 mm across and 20 mm tall, a 5.5 mm bore through it, and a film across the bore 6 mm up, facing down: the face of no thickness a JSCAD union leaves where a solid closed a bore that was then cut through. Stood 30 mm up, as a part sits in an assembly: away from the origin. */
export const wheel = () => [
  ...faces(
    jscad.booleans.subtract(
      cylinder({ radius: 9, height: 20, center: [0, 0, 40] }),
      cylinder({ radius: 2.75, height: 40, center: [0, 0, 40] }),
    ),
  ),
  Array.from({ length: 32 }, (_, i) => [
    2.75 * Math.cos((-i * Math.PI) / 16),
    2.75 * Math.sin((-i * Math.PI) / 16),
    36,
  ]),
];
/** A shaft of a diameter, through the wheel's bore. */
export const shaft = (d) => faces(cylinder({ radius: d / 2, height: 40, center: [0, 0, 40] }));
