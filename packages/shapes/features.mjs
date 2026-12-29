// Print-aware features: the holes, pockets and ribs printed parts keep needing, drawn so they print without supports
// in the part's print orientation (z up, the bed at the bottom). Each returns a JSCAD geom3 to subtract from the part
// (crushRibs: to add). Sizes come in as plain numbers, from rules (m3.countersunk_head, m3.nut_flats, x1c.hole_comp …):
// no numbers live here. @rulecad/fixings reads a thread's rule set and the printer's and calls these with the figures.
// Every feature starts at a point on a face (at) and goes into the material along a direction (into): '+x', '-x',
// '+y', '-y', '+z' (up from the bed) or '-z' (down from a top face).
//   countersinkCut({ hole, head, length, at, into, teardrop })   a flat-head screw's hole and its 90° cone, the head flush
//     with the face at `at`
//   teardropHole({ d, length, at, into, through })   a round hole across a part (into ±x or ±y) with a 45° pointed
//     roof; through: it runs on out of the far face too (a hole exactly as long as the wall is thick)
//   nutPocketCut({ flats, height, hole, at, into, bridge })   a hex pocket for a captive nut, open at the face: going up
//     (+z) it gets a 45° hexagonal roof to the hole; across (±x, ±y) a flat top as long as a side, and given the
//     printer's bridge, a longer one rises at 45° from each end to a flat that wide
//   crushRibs({ at, into, z, radius, protrude })   half-round ribs standing protrude into a pocket from its wall, each at
//     a point on the wall (at: [[x, y], …]) facing into the pocket (into: [[nx, ny], …], unit vectors), from z[0] to z[1]
//   wallOpening({ width, height, depth, at, into })   a square-cornered opening through an upright wall (into ±x or ±y),
//     from the point at on its face (centred), depth into it. Its top is a bridge as wide as the opening: given the
//     printer's bridge, a wider one rises at 45° each side to a flat that wide (height is the square part): its top is
//     height / 2 + (width - bridge) / 2 above at, its bottom height / 2 below it
//   plug(set, { at, into, length })   a cable's plug pushed home in its socket, from a connector's rule set (usb-c,
//     usb-a, micro-usb, barrel-jack-5-5): not a cutter but a reference solid, to fit a case's port against. at is the
//     centre of the socket's mouth, into the way the plug goes in: its metal shell runs on into the socket, its
//     overmould (the moulded grip) back out from the mouth, `length` long
import jscad from '@jscad/modeling';
import { refuse } from '@rulecad/variables';
import { lathe, teardrop } from './profiles.mjs';
import { seal } from './seal.mjs';
import { sizes, range, optionsOf, placed, point, shown } from './sizes.mjs';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3), as @jscad/modeling's types name it
 */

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
  if (!turn)
    refuse('shapes.input', `into must be +x, -x, +y, -y, +z or -z (got ${into})`, { field: 'into', got: into });
  return placed(at, turn(g));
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

/**
 * A flat-head screw's hole and 90° countersink, the head flush with the face at `at`, to subtract.
 * @param {{ hole: number, head: number, length: number, at?: number[], into?: string, teardrop?: boolean }} options
 */
export function countersinkCut(options) {
  const {
    hole,
    head,
    length,
    at = [0, 0, 0],
    into = '-z',
    teardrop: tear_ = across(into),
  } = optionsOf('countersinkCut', options);
  sizes('countersinkCut', { hole, head, length });
  if (head <= hole)
    refuse('shapes.fit', `countersinkCut: a head ${head} mm across is no wider than its ${hole} mm hole`, {
      field: 'head',
      got: head,
    });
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

/**
 * A round hole across a part, with a 45° roof so it prints without support.
 * @param {{ d: number, length: number, at?: number[], into?: string, through?: boolean }} options
 */
export function teardropHole(options) {
  const { d, length, at = [0, 0, 0], into = '+x', through = false } = optionsOf('teardropHole', options);
  sizes('teardropHole', { d, length });
  if (!across(into))
    refuse('shapes.input', 'teardropHole goes across a part: into ±x or ±y (a hole up or down is a plain cylinder)', {
      field: 'into',
      got: into,
    });
  // through: out past the far face as it starts out past the near one, so a hole exactly as long as its wall leaves no
  // skin of faces lying on each other
  return along(tear(d / 2, d / 2, OUT, -length - (through ? OUT : 0), UP[into]), into, at);
}

/**
 * A hex pocket for a captive nut, open at the face at `at`, with its roof drawn to print. Across a part, given the
 * printer's bridge, a top flat wider than that rises at 45° from each end to a flat that wide.
 * @param {{ flats: number, height: number, hole: number, at?: number[], into?: string, bridge?: number }} options
 */
export function nutPocketCut(options) {
  const { flats, height, hole, at = [0, 0, 0], into = '-z', bridge } = optionsOf('nutPocketCut', options);
  sizes('nutPocketCut', { flats, height, hole, ...(bridge != null ? { bridge } : {}) });
  if (hole >= flats)
    refuse('shapes.fit', `nutPocketCut: a hole ${hole} mm across is no narrower than the nut's ${flats} mm flats`, {
      field: 'hole',
      got: hole,
    });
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

// Two numbers, [x, y], as a list or anything else a loop goes through
const isPair = (p) =>
  typeof p?.[Symbol.iterator] === 'function' && [...p].slice(0, 2).filter(Number.isFinite).length === 2;

/**
 * Half-round crush ribs on a pocket's wall, for a press fit that takes a range of sizes. To add to the part.
 * @param {{ at: number[][], into: number[][], z: number[], radius: number, protrude: number }} options
 */
export function crushRibs(options) {
  const { at, into, z, radius, protrude } = optionsOf('crushRibs', options);
  sizes('crushRibs', { radius, protrude });
  // (a rib's centre sits radius - protrude behind the wall: standing out further, it floats clear of the wall)
  if (protrude > radius)
    refuse(
      'shapes.fit',
      `crushRibs: ribs ${radius} mm in radius stand at most ${radius} mm out of the wall, or they float clear of it ` +
        `(got protrude ${protrude})`,
      { field: 'protrude', got: protrude },
    );
  range('crushRibs', 'z', z);
  if (!Array.isArray(at) || !at.length || !at.every(isPair))
    refuse('shapes.input', `crushRibs: at is a list of points on the wall, [[x, y], …] (got ${shown(at)})`, {
      field: 'at',
      got: at,
    });
  // (a direction left out of the list is the first one's)
  if (!Array.isArray(into) || !isPair(into[0]) || !into.every((d) => !d || isPair(d)))
    refuse(
      'shapes.input',
      `crushRibs: into is a list of directions into the pocket, [[nx, ny], …] (got ${shown(into)})`,
      { field: 'into', got: into },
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

/**
 * A square-cornered opening through an upright wall (a cable's plug, a switch), centred on at: at is the middle of the
 * opening's square part on the face it enters by, so its bottom is height / 2 below at. Wider than the printer's bridge,
 * its roof rises a further (width - bridge) / 2 above height / 2.
 * @param {{ width: number, height: number, depth: number, at?: number[], into?: string, bridge?: number }} options
 */
export function wallOpening(options) {
  const { width, height, depth, at = [0, 0, 0], into = '-y', bridge } = optionsOf('wallOpening', options);
  sizes('wallOpening', { width, height, depth, ...(bridge != null ? { bridge } : {}) });
  if (!across(into))
    refuse('shapes.input', 'wallOpening goes through an upright wall: into ±x or ±y', { field: 'into', got: into });
  point('wallOpening', at);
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

// The overmould's front face sits at the socket's mouth: a real plug stops a little short of it (USB-C's about 0.45 mm),
// so a plug drawn home this far reaches deeper into a recessed port than a real one, which is on the safe side
/**
 * A cable's plug pushed home in its socket, as a reference solid (never printed) for a fit against a case's port: its
 * metal shell and, behind it, its overmould, the moulded grip a port must clear. The sizes come from a connector's
 * rule set as a design reads it (`v['usb-c']`, `v['usb-a']`, `v['micro-usb']`, `v['barrel-jack-5-5']`): a flat plug
 * gives plug_width and plug_height, a round one plug_diameter; the overmould is overmould_width and overmould_height,
 * or overmould_diameter. Flat ones are drawn square-cornered and round ones round, each its full size all along: on the
 * safe side of a real plug's rounded corners. A flat plug lies flat, its width across and its height up (z), whichever
 * way it goes in; going in up or down (±z) its width is along x.
 * @param {{ plug_width?: number, plug_height?: number, plug_diameter?: number, plug_length: number, overmould_width?: number, overmould_height?: number, overmould_diameter?: number, overmould_length?: number }} set
 * @param {{ at?: number[], into?: '+x' | '-x' | '+y' | '-y' | '+z' | '-z', length?: number }} [o]
 *   at: the centre of the socket's mouth (default the origin); into: the way the plug goes in (default +y); length:
 *   how far the overmould runs back out of the mouth (default the set's overmould_length)
 * @returns {Solid & { overmould: number[], shell: number[] }} a JSCAD geom3, the plug and its overmould as one closed solid, with .overmould [width, height] and
 *   .shell [width, height] as drawn
 */
export function plug(set, o = {}) {
  const { at = [0, 0, 0], into = '+y', length } = optionsOf('plug', o);
  const what = 'plug';
  if (!set || typeof set !== 'object')
    refuse(
      'shapes.input',
      `plug: give it a connector's rule set as the design reads it (v['usb-c']), not ${String(set)}`,
      { field: 'set', got: set },
    );
  const round = set.plug_diameter != null,
    roundGrip = set.overmould_diameter != null;
  const shell = round ? [set.plug_diameter, set.plug_diameter] : [set.plug_width, set.plug_height],
    grip = roundGrip ? [set.overmould_diameter, set.overmould_diameter] : [set.overmould_width, set.overmould_height],
    reach = length ?? set.overmould_length;
  sizes(what, {
    ...(round ? { plug_diameter: shell[0] } : { plug_width: shell[0], plug_height: shell[1] }),
    plug_length: set.plug_length,
    ...(roundGrip ? { overmould_diameter: grip[0] } : { overmould_width: grip[0], overmould_height: grip[1] }),
    [length != null ? 'length' : 'overmould_length']: reach,
  });
  if (shell[0] > grip[0] || shell[1] > grip[1])
    refuse(
      'shapes.fit',
      `plug: a ${shell[0]} x ${shell[1]} mm plug is bigger than its ${grip[0]} x ${grip[1]} mm overmould: check the rule set`,
      {
        field: shell[0] > grip[0] ? (round ? 'plug_diameter' : 'plug_width') : 'plug_height',
        got: shell[0] > grip[0] ? shell[0] : shell[1],
      },
    );
  if (!['+x', '-x', '+y', '-y', '+z', '-z'].includes(into))
    refuse('shapes.input', `plug: into must be +x, -x, +y, -y, +z or -z (got ${into})`, { field: 'into', got: into });
  // Drawn going down from z = 0 (into the socket) and turned by along(): turned to ±x, the drawing's x is up, so a flat
  // plug's height is drawn along x there; else along y
  const flip = into.endsWith('x'),
    sec = ([w, h]) => (flip ? [h, w] : [w, h]);
  const L = set.plug_length,
    // (the shell runs a little into the overmould, so the two are one solid once their seams are joined)
    inGrip = Math.min(1, reach / 2);
  const body = round
    ? translate([0, 0, (inGrip - L) / 2], cylinder({ radius: shell[0] / 2, height: L + inGrip, segments: 48 }))
    : translate([0, 0, (inGrip - L) / 2], cuboid({ size: [...sec(shell), L + inGrip] }));
  const back = roundGrip
    ? translate([0, 0, reach / 2], cylinder({ radius: grip[0] / 2, height: reach, segments: 48 }))
    : translate([0, 0, reach / 2], cuboid({ size: [...sec(grip), reach] }));
  return Object.assign(along(seal(union(body, back)), into, at), { overmould: grip, shell });
}

/**
 * The old name of countersinkCut, kept for one release (#490): @rulecad/fixings' countersink takes a thread by name and means
 * another thing, so this one is countersinkCut.
 * @deprecated use countersinkCut
 */
export const countersink = countersinkCut;

/**
 * The old name of nutPocketCut, kept for one release (#490): @rulecad/fixings' nutPocket takes a thread by name and means
 * another thing, so this one is nutPocketCut.
 * @deprecated use nutPocketCut
 */
export const nutPocket = nutPocketCut;
