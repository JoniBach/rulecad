// The catapult: a pusher on a two-leaf spring, caught by a latch, built as a lamina, whole and broken in each of the ways
// the checks must find. Shared by lamina-catapult.test.mjs (whole, and held by hand) and lamina-catapult-broken.test.mjs
// (broken): one file's tests run one after another, and the broken catapults alone took about eleven minutes on CI, so
// in two files the test runner can put them in different parts.
import jscad from '@jscad/modeling';
import { lamina, flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' }),
  fdm = { line: 0.42, layer: 0.2 };
const rect = (x0, y0, x1, y1) =>
  jscad.primitives.polygon({
    points: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
  });
// A pusher on a two-leaf spring standing up (it moves back, -x, as the spring's travel grows), caught when cocked by a
// hook on a leaf latch: the pusher's tooth rides down the hook's ramp and the hook springs up behind it. A state lowers
// the latch to let it go. Options break it one way at a time. catapultSpec is its spec, for lamina() or its stages
// (lamina-stages.test.mjs); catapult builds it.
export const catapult = (o = {}) => lamina(catapultSpec(o));
export function catapultSpec({
  lead = 30,
  engage = 1.5,
  release = 2.6,
  wall = 7,
  floorTop = 0.5,
  fuse = 0,
  bite = 15,
  set = false,
} = {}) {
  const g = 0.3,
    stroke = 6,
    L = 46,
    t = 0.84,
    round = 1.5,
    half = 4 + t + round,
    drop = (q) => (3 * q * q) / (5 * L),
    under = L - g - drop(7);
  const yL = L - 6,
    px = 10,
    len = 22,
    xc = px + len - 3,
    hook = engage + g,
    run = hook / Math.tan((lead * Math.PI) / 180),
    lean = Math.tan((bite * Math.PI) / 180);
  // The tooth's front face matches the catch's (leaning back by the bite) where the cocked pusher meets it
  const top = L + 0.5,
    bottom = L - (engage + g + drop(7)),
    face = (y) => xc + stroke - (y - drop(stroke) - (under - hook)) * lean;
  return {
    height: 6,
    gap: g,
    material: petg,
    printer: fdm,
    check: { across: false, bite: 0 }, // (its leaves twist out of the plane: the guide test covers that; its hook swings the way the spring pulls, so square is the best it can bite)
    ground: [
      rect(-20, -6, 40, -3 + floorTop), // the floor, run into the spring's base block
      rect(-half - wall - 3, -6, -half - wall, L + 3), // the back wall: the spring's stop
      rect(px - 3, -6, px, yL + 2), // the latch's post
      rect(xc - 2, -6, xc + 6, yL - t / 2 - 3), // the latch's stop, under the hook
      ...(fuse ? [rect(4 + t + fuse, 5, 4 + t + fuse + 2, 20)] : []), // a block beside the front leaf
    ],
    bodies: {
      pusher: [
        rect(-half, L, xc + 10, L + 6),
        jscad.primitives.polygon({
          points: [
            [face(top) - 1.2, top],
            [face(bottom) - 1.2, bottom],
            [face(bottom), bottom],
            [face(top), top],
          ],
        }),
      ],
      hook: jscad.primitives.polygon({
        points: [
          [xc, yL - t / 2],
          [xc + 1 + run, yL - t / 2],
          [xc + 1 + run, under - hook],
          [xc + 1, under],
          [xc - hook * lean, under],
          [xc, under - hook],
        ],
      }),
    },
    joints: {
      spring: {
        kind: 'parallelGuide',
        params: { length: L, thickness: t, gap: 8, shuttle: 3, base: 3, fillet: round, into: t },
        at: [0, 0],
        angle: 90,
        from: 'ground',
        to: 'pusher',
      },
      latch: {
        kind: 'leaf',
        params: { length: len, thickness: t, fillet: 1, into: t },
        at: [px, yL],
        angle: 0,
        from: 'ground',
        to: 'hook',
      },
    },
    follows: { latch: { by: ['pusher'], give: -1 }, spring: { by: ['hook'], give: 1 } }, // the hook rides down the tooth; lowered, it presses the pusher back a little
    states: {
      drawn: { spring: stroke + 0.6 },
      ...(set ? { set: { spring: stroke } } : {}),
      cocked: { spring: stroke },
      released: { spring: stroke, latch: -release },
      fired: { latch: -release },
    },
    sequence: ['rest', 'drawn', ...(set ? ['set'] : []), 'cocked', 'released', 'fired', 'rest'], // (set: the hand brings it on to the hook first, and holds it there)
    holds: { cocked: [['spring', 'hook']] },
  };
}
/** The findings at fail, of one code or of any. @param {any} m @param {string} [code] */
export const fails = (m, code) => m.findings.filter((f) => f.level === 'fail' && (!code || f.code === code));
