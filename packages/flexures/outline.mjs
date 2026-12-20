// The outlines the catalogue's flexures are drawn from, written once (issue #468): a rectangle by its edges, a beam's
// outline along its profile, a pad square to a beam's end, and an outline turned anticlockwise, as JSCAD wants it.
// Points and directions are [x, y] in mm; the shapes are JSCAD's flat ones (geom2). It imports only pivots.mjs (the
// vector sums the catalogue shares) and @rulecad/fea/geom (the kit's shared geometry): any module above pivots.mjs
// may import it.
import jscad from '@jscad/modeling';
import { anticlockwise } from '@rulecad/fea/geom';
import { sub, add, mul, unit } from './pivots.mjs';

const { polygon, rectangle } = jscad.primitives;

/**
 * A rectangle from x0 to x1 and y0 to y1.
 * @param {number} x0 @param {number} x1 @param {number} y0 @param {number} y1
 */
export const rect = (x0, x1, y0, y1) => rectangle({ size: [x1 - x0, y1 - y0], center: [(x0 + x1) / 2, (y0 + y1) / 2] });

/**
 * An outline from points either way round, as a JSCAD shape: anticlockwise, as JSCAD's outlines run.
 * @param {number[][]} pts
 */
export const outlineOf = (pts) => polygon({ points: anticlockwise(pts) });

/**
 * A beam's outline from a to b, its profile's half-thickness along it (half(s), s from 0 at a to L at b), running on
 * `into` past both ends at half of t; r: the rounds at its ends, drawn finely.
 * @param {number[]} a @param {number[]} b @param {(s: number) => number} half @param {number} L @param {number} t
 * @param {number} into @param {number} [r]
 */
export function beamOutline(a, b, half, L, t, into, r = 0) {
  const u = unit(sub(b, a)),
    n = [-u[1], u[0]],
    m = 120,
    top = [],
    bottom = [],
    fine = r ? Array.from({ length: 33 }, (_, i) => (r * i) / 32) : []; // the rounds, finely
  const ss = [
    -into,
    ...[...new Set([...Array.from({ length: m + 1 }, (_, i) => (L * i) / m), ...fine, ...fine.map((x) => L - x)])].sort(
      (x, y) => x - y,
    ),
    L + into,
  ];
  for (const s of ss) {
    const h = s < 0 || s > L ? t / 2 : half(s);
    const c = add(a, mul(u, s));
    top.push(add(c, mul(n, h)));
    bottom.push(sub(c, mul(n, h)));
  }
  return polygon({ points: [...bottom, ...top.reverse()] });
}

/**
 * A pad at a beam's end, square to the beam, so the beam's rounds meet a flat face: `along` long from `at` along u,
 * `across` wide.
 * @param {number[]} at @param {number[]} u a unit direction @param {number} along @param {number} across
 */
export const pad = (at, u, along, across) => {
  const n = [-u[1], u[0]],
    c = add(at, mul(u, along / 2));
  return polygon({
    points: [
      add(sub(c, mul(u, along / 2)), mul(n, across / 2)),
      sub(sub(c, mul(u, along / 2)), mul(n, across / 2)),
      sub(add(c, mul(u, along / 2)), mul(n, across / 2)),
      add(add(c, mul(u, along / 2)), mul(n, across / 2)),
    ],
  });
};
