// Print-aware features: the holes, pockets and ribs printed parts keep needing, drawn so they print without supports
// in the part's print orientation (z up, the bed at the bottom). Each returns a JSCAD geom3 to subtract from the part
// (crushRibs: to add). Sizes come in as plain numbers, from rules (m3.countersunk_head, m3.nut_flats, x1c.hole_comp …):
// no numbers live here. @rulecad/fixings reads a thread's rule set and the printer's and calls these with the figures.
// Every feature starts at a point on a face (at) and goes into the material along a direction (into): '+x', '-x',
// '+y', '-y', '+z' (up from the bed) or '-z' (down from a top face).
//   countersink({ hole, head, length, at, into, teardrop })   a flat-head screw's hole and its 90° cone, the head flush
//     with the face at `at`
//   teardropHole({ d, length, at, into, through })   a round hole across a part (into ±x or ±y) with a 45° pointed
//     roof; through: it runs on out of the far face too (a hole exactly as long as the wall is thick)
//   nutPocket({ flats, height, hole, at, into, bridge })   a hex pocket for a captive nut, open at the face: going up
//     (+z) it gets a 45° hexagonal roof to the hole; across (±x, ±y) a flat top as long as a side, and given the
//     printer's bridge, a longer one rises at 45° from each end to a flat that wide
//   crushRibs({ at, into, z, radius, protrude })   half-round ribs standing protrude into a pocket from its wall, each at
//     a point on the wall (at: [[x, y], …]) facing into the pocket (into: [[nx, ny], …], unit vectors), from z[0] to z[1]
//   wallOpening({ width, height, depth, at, into })   a square-cornered opening through an upright wall (into ±x or ±y),
//     from the point at on its face (centred), depth into it. Its top is a bridge as wide as the opening: given the
//     printer's bridge, a wider one rises at 45° each side to a flat that wide (height is the square part)
import jscad from '@jscad/modeling';
import { lathe, teardrop } from './profiles.mjs';
import { seal } from './seal.mjs';
import { sizes, range } from './sizes.mjs';

const { cylinder, cylinderElliptic, cuboid } = jscad.primitives,
  { translate, rotateX, rotateY, rotateZ } = jscad.transforms;
const { hull } = jscad.hulls,
  { union } = jscad.booleans;
const TINY = 1e-3; // a slice's thickness, where a hull comes to a point
const OUT = 0.1; // how far a cutter starts outside the face it enters by, so no faces lie on each other
const EDGE = 0.05; // a ridge's width: a sharp point, without the slivers a vanishing one leaves

// A cutter drawn going down from z = 0 (into = -z), turned to go along `into` from the origin, then moved to `at`
function along(g, into, at = [0, 0, 0]) {
  const turn = {
    '-z': (x) => x,
    '+z': (x) => rotateX(Math.PI, x),
    '+x': (x) => rotateY(-Math.PI / 2, x),
    '-x': (x) => rotateY(Math.PI / 2, x),
    '+y': (x) => rotateX(Math.PI / 2, x),
    '-y': (x) => rotateX(-Math.PI / 2, x),
  }[into];
  if (!turn) throw new Error(`into must be +x, -x, +y, -y, +z or -z (got ${into})`);
  return translate(at, turn(g));
}
// Which way is up (+z in the part) in a cutter's own drawing, for one going across: where its roof points
const UP = { '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] };
const across = (into) => into in UP;

// A round cutter from z = z0 down to z1, and its 45° ridge on the up side (r(z) the radius at each end)
function tear(r0, r1, z0, z1, up) {
  // The ridge: a thin square turned 45° about the cutter's axis, its far corner at r√2, so the roof meets it at 45°
  const ridge = (r, z) =>
    translate(
      [up[0] * (r * Math.SQRT2 - EDGE / Math.SQRT2), up[1] * (r * Math.SQRT2 - EDGE / Math.SQRT2), z],
      rotateZ(Math.PI / 4, cuboid({ size: [EDGE, EDGE, TINY] })),
    );
  const round =
    r0 === r1
      ? translate([0, 0, (z0 + z1) / 2], cylinder({ radius: r0, height: Math.abs(z0 - z1), segments: 48 }))
      : translate(
          [0, 0, (z0 + z1) / 2],
          cylinderElliptic({ height: Math.abs(z0 - z1), startRadius: [r1, r1], endRadius: [r0, r0], segments: 48 }),
        );
  return up ? hull(round, ridge(r0, z0), ridge(r1, z1)) : round;
}

// Sizes are lengths above 0 (sizes.mjs): a feature given 0 or less (or nothing) says so by name, rather than drawing
// garbage; sizes that contradict each other (a head inside its hole) are refused the same way

/** A flat-head screw's hole and 90° countersink, the head flush with the face at `at`. */
export function countersink({ hole, head, length, at = [0, 0, 0], into = '-z', teardrop: tear_ = across(into) }) {
  sizes('countersink', { hole, head, length });
  if (head <= hole) throw new Error(`countersink: a head ${head} mm across is no wider than its ${hole} mm hole`);
  const up = tear_ ? UP[into] : null,
    cone = (head - hole) / 2,
    rings = [
      [head / 2, OUT],
      [head / 2, 0],
      [hole / 2, -cone],
      // (a cutter shorter than its cone still has the whole cone, so the head sits flush, as it always has)
      ...(length > cone ? [[hole / 2, -length]] : []),
    ];
  // One outline, the head, the cone and the hole, drawn as one closed solid: no seams between pieces for a boolean to
  // leave open. Across a part every section is a teardrop (36 corners round its 270° of circle: the corners of a
  // whole circle of 48); going up or down it is turned, 48 faces round
  return along(up ? teardrop(rings, up, 36) : lathe(rings, 48), into, at);
}

/** A round hole across a part, with a 45° roof so it prints without support. */
export function teardropHole({ d, length, at = [0, 0, 0], into = '+x', through = false }) {
  sizes('teardropHole', { d, length });
  if (!across(into))
    throw new Error('teardropHole goes across a part: into ±x or ±y (a hole up or down is a plain cylinder)');
  // through: out past the far face as it starts out past the near one, so a hole exactly as long as its wall leaves no
  // skin of faces lying on each other
  return along(tear(d / 2, d / 2, OUT, -length - (through ? OUT : 0), UP[into]), into, at);
}

/** A hex pocket for a captive nut, open at the face at `at`, with its roof drawn to print. Across a part, given the
 * printer's bridge, a top flat wider than that rises at 45° from each end to a flat that wide. */
export function nutPocket({ flats, height, hole, at = [0, 0, 0], into = '-z', bridge }) {
  sizes('nutPocket', { flats, height, hole, ...(bridge != null ? { bridge } : {}) });
  if (hole >= flats)
    throw new Error(`nutPocket: a hole ${hole} mm across is no narrower than the nut's ${flats} mm flats`);
  const corner = flats / 2 / Math.cos(Math.PI / 6);
  // Across, a flat on top (a bridge as long as a side, which is the corner's radius); going up, a corner along x
  const hex = (g) => (across(into) && UP[into][0] !== 0 ? rotateZ(Math.PI / 6, g) : g);
  const pocket = translate([0, 0, -height / 2], cylinder({ radius: corner, height, segments: 6 }));
  if (across(into) && bridge != null && corner > bridge) {
    // the flat's ends rise at 45° to a slab `bridge` wide, (corner - bridge) / 2 above it, and the hull joins them
    const [ux, uy] = UP[into],
      lift = flats / 2 + (corner - bridge) / 2,
      top = translate(
        [ux * lift, uy * lift, -height / 2],
        cuboid({ size: ux ? [TINY, bridge, height] : [bridge, TINY, height] }),
      );
    return along(hull(hex(pocket), top), into, at);
  }
  if (into !== '+z') return along(hex(pocket), into, at);
  // Going up from the bed face: a 45° hexagonal roof from the corners to the hole, so nothing spans
  const rise = corner - hole / 2;
  const roof = translate(
    [0, 0, -height - rise / 2],
    cylinderElliptic({ height: rise, startRadius: [hole / 2, hole / 2], endRadius: [corner, corner], segments: 6 }),
  );
  return along(union(pocket, roof), into, at);
}

/** Half-round crush ribs on a pocket's wall, for a press fit that takes a range of sizes. To add to the part. */
export function crushRibs({ at, into, z, radius, protrude }) {
  sizes('crushRibs', { radius, protrude });
  // (a rib's centre sits radius - protrude behind the wall: standing out further, it floats clear of the wall)
  if (protrude > radius)
    throw new Error(
      `crushRibs: ribs ${radius} mm in radius stand at most ${radius} mm out of the wall, or they float clear of it ` +
        `(got protrude ${protrude})`,
    );
  range('crushRibs', 'z', z);
  if (!Array.isArray(at) || !at.length)
    throw new Error(`crushRibs: at is a list of points on the wall, [[x, y], …] (got ${JSON.stringify(at)})`);
  if (!Array.isArray(into) || !into.length)
    throw new Error(
      `crushRibs: into is a list of directions into the pocket, [[nx, ny], …] (got ${JSON.stringify(into)})`,
    );
  // (ribs close enough to cross: their seams joined, so the ribs are one closed solid)
  return seal(
    union(
      ...at.map(([x, y], i) => {
        const [nx, ny] = into[i] || into[0],
          back = radius - protrude;
        return translate(
          [x - nx * back, y - ny * back, (z[0] + z[1]) / 2],
          cylinder({ radius, height: z[1] - z[0], segments: 24 }),
        );
      }),
    ),
  );
}

/** A square-cornered opening through an upright wall, centred on at (a cable's plug, a switch). */
export function wallOpening({ width, height, depth, at = [0, 0, 0], into = '-y', bridge }) {
  sizes('wallOpening', { width, height, depth, ...(bridge != null ? { bridge } : {}) });
  if (!across(into)) throw new Error('wallOpening goes through an upright wall: into ±x or ±y');
  const long = depth + OUT,
    w = into.endsWith('x') ? [long, width, height] : [width, long, height],
    dir = into[0] === '+' ? 1 : -1;
  const off = into.endsWith('x') ? [(dir * (depth - OUT)) / 2, 0, 0] : [0, (dir * (depth - OUT)) / 2, 0];
  const box = cuboid({ size: w });
  if (bridge == null || width <= bridge)
    return translate(
      at.map((a, k) => a + off[k]),
      box,
    );
  // Wider than the printer bridges: the top rises at 45° each side to a flat as wide as it can span
  const rise = (width - bridge) / 2,
    top = translate(
      [0, 0, height / 2 + rise],
      cuboid({ size: into.endsWith('x') ? [long, bridge, TINY] : [bridge, long, TINY] }),
    );
  return translate(
    at.map((a, k) => a + off[k]),
    hull(box, top),
  );
}
