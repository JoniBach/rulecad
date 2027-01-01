// Enclosure helpers: the pieces printed cases are made of, drawn the same way everywhere, so a family of parts looks
// like one system. Footprints are in x and y, centred on 0; z is up, from the bed. Every slope is 45 degrees, so
// everything prints without supports when the part lies as drawn.
//   rectOutline(w, h, { round, bevel })   a rectangle with rounded (round: radius) or cut (bevel: along each side) corners
//   slab({ width, height, depth, round, bevel, bottom, top })   a block on that outline; bottom and top slope its lower
//     and upper edges in at 45 degrees (bottom: against elephant's foot; top: a bevelled front edge)
//   shell({ ...slab, wall, floor })   a slab hollowed out from floor up, open at the top
//   lid({ width, height, round, bevel, thick, edge, wall, fit, lip, ring })   a lid printed face down: its front edge
//     sloped (edge), a lip on top that drops inside a shell's walls (fit away) to locate it
//   dovetail({ base, height, gap })   a rail's 2D profile, rising from y = 0 (gap > 0: the slot that takes it, gap clear
//     of the rail square to each sloping flank, and gap deeper)
//   gabled([x0, x1], [y0, y1], [z0, z1], axis)   a box with a 45 degree gabled roof, for openings in upright walls
//   diamond(size, axis)   a square hole turned 45 degrees about axis ('x' | 'y'), for small holes in upright walls
//   vents({ count, width, pitch, length, depth })   slots side by side along x, centred, each length long in z
import jscad from '@jscad/modeling';
import { refuse } from '@rulecad/variables';
import { seal } from './seal.mjs';
import { sizes, atLeast0, range, optionsOf, byJscad, counts, sides } from './sizes.mjs';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3), as @jscad/modeling's types name it
 */
/**
 * @typedef {import('@jscad/modeling').geometries.geom2.Geom2} Outline a JSCAD outline (geom2), as @jscad/modeling's types name it
 */

const { polygon, roundedRectangle, rectangle, cuboid } = jscad.primitives,
  { extrudeLinear } = jscad.extrusions;
const { translate, rotateX, rotateY } = jscad.transforms,
  { subtract, union } = jscad.booleans,
  { hull } = jscad.hulls;
const THIN = 1e-3; // the height of a slice that hulls join into slopes

/**
 * A rectangle with rounded or cut corners, centred on 0.
 * @param {number} w @param {number} h
 * @param {{ round?: number, bevel?: number, segments?: number }} [options]
 * @returns {Outline}
 */
export function rectOutline(w, h, options = {}) {
  const { round = 0, bevel = 0, segments = 32 } = optionsOf('rectOutline', options);
  if (!(w > 0) || !(h > 0))
    // (NaN and missing too)
    refuse(
      'shapes.input',
      `rectOutline: ${w} × ${h} mm is not a shape`,
      w > 0 ? { field: 'h', got: h } : { field: 'w', got: w },
    );
  sizes('rectOutline', { w, h }); // (a text or Infinity, which are above 0 and no size)
  if (round > 0) {
    sides('rectOutline', segments);
    const roundRadius = Math.min(round, w / 2 - THIN, h / 2 - THIN);
    return byJscad('segments', segments, () => roundedRectangle({ size: [w, h], roundRadius, segments }));
  }
  if (bevel > 0) {
    const b = Math.min(bevel, w / 2, h / 2);
    return polygon({
      points: [
        [-w / 2 + b, -h / 2],
        [w / 2 - b, -h / 2],
        [w / 2, -h / 2 + b],
        [w / 2, h / 2 - b],
        [w / 2 - b, h / 2],
        [-w / 2 + b, h / 2],
        [-w / 2, h / 2 - b],
        [-w / 2, -h / 2 + b],
      ],
    });
  }
  return rectangle({ size: [w, h] });
}

// The outline moved in by d all round: a rounded corner keeps its centre, a cut corner its angle
const inset = (o, d) => ({
  ...o,
  width: o.width - d * 2,
  height: o.height - d * 2,
  round: o.round ? Math.max(o.round - d, 0) : 0,
  bevel: o.bevel ? Math.max(o.bevel - d * (2 - Math.SQRT2), 0) : 0,
});
const slice = (o, d, z0, z1 = z0 + THIN) =>
  translate(
    [0, 0, z0],
    extrudeLinear({ height: z1 - z0 }, rectOutline(o.width - d * 2, o.height - d * 2, inset(o, d))),
  );

// A slab's sizes, checked in the name of the helper that was called (slab, shell or lid); lower: what that helper calls
// the slope of the lower edges
function slabSizes(what, { width, height, depth, round = 0, bevel = 0, bottom = 0, top = 0 }, lower = 'bottom') {
  sizes(what, { width, height, depth });
  atLeast0(what, { round, bevel, bottom, top });
  // (the larger of the two is the one to change)
  if (bottom + top >= depth)
    refuse(
      'shapes.fit',
      `${what}: slopes of ${bottom} and ${top} mm need more than ${depth} mm of depth`,
      top > bottom ? { field: 'top', got: top } : { field: lower, got: bottom },
    );
}

// Slopes that come in from both sides leave a face between them
function slabFaces(what, { width, height, bottom = 0, top = 0 }, lower = 'bottom') {
  for (const [field, got] of [
    [lower, bottom],
    ['top', top],
  ])
    if (!(width - got * 2 > 0 && height - got * 2 > 0))
      refuse(
        'shapes.fit',
        `${what}: ${field} is a slope of ${got} mm, which leaves no face on ${width} × ${height} mm`,
        {
          field,
          got,
        },
      );
}

/**
 * A block on an outline, its lower and upper edges sloped in at 45 degrees by bottom and top.
 * @param {{ width: number, height: number, depth: number, round?: number, bevel?: number, bottom?: number, top?: number, segments?: number }} options
 * @returns {Solid}
 */
export function slab(options) {
  const { width, height, depth, round = 0, bevel = 0, bottom = 0, top = 0, segments = 32 } = optionsOf('slab', options);
  slabSizes('slab', { width, height, depth, round, bevel, bottom, top });
  slabFaces('slab', { width, height, bottom, top });
  const o = { width, height, round, bevel, segments };
  if (!bottom && !top) return slice(o, 0, 0, depth);
  return hull(slice(o, bottom, 0), slice(o, 0, bottom, depth - top), slice(o, top, depth - THIN));
}

/**
 * A slab hollowed from floor up, open at the top; the walls wall thick.
 * @param {{ wall: number, floor: number, width: number, height: number, depth: number, round?: number, bevel?: number, bottom?: number, top?: number, segments?: number }} options
 * @returns {Solid}
 */
export function shell(options) {
  const { wall, floor, ...o } = optionsOf('shell', options);
  slabSizes('shell', o);
  sizes('shell', { wall, floor });
  if (wall * 2 >= Math.min(o.width, o.height))
    refuse('shapes.fit', `shell: walls ${wall} mm thick leave no room inside ${o.width} × ${o.height} mm`, {
      field: 'wall',
      got: wall,
    });
  if (floor >= o.depth)
    refuse('shapes.fit', `shell: a floor ${floor} mm thick leaves no room in ${o.depth} mm of depth`, {
      field: 'floor',
      got: floor,
    });
  // (the sloped edges come in towards the room: by the wall's thickness, they would open the room's side)
  const { bottom = 0, top = 0 } = o;
  if (bottom - floor >= wall)
    refuse(
      'shapes.fit',
      `shell: a bottom slope of ${bottom} mm cuts through walls ${wall} mm thick above a ${floor} mm floor: ` +
        `make the slope smaller, or the floor or walls thicker`,
      { field: 'bottom', got: bottom },
    );
  if (top >= wall)
    refuse(
      'shapes.fit',
      `shell: a top slope of ${top} mm cuts through walls ${wall} mm thick: make it less than the wall`,
      { field: 'top', got: top },
    );
  slabFaces('shell', o);
  const room = inset({ ...o, round: o.round || 0, bevel: o.bevel || 0 }, wall);
  // (the room's walls meet the slab's top face part way along its edges: those seams joined, a closed solid)
  return seal(
    subtract(
      slab(o),
      translate([0, 0, floor], extrudeLinear({ height: o.depth }, rectOutline(room.width, room.height, room))),
    ),
  );
}

/**
 * A lid printed face down: a plate thick deep whose front edge slopes in by edge (on the bed), and on top a lip, ring
 * wide, that drops lip deep inside a shell's walls (wall thick) with fit to spare.
 * @param {{ width: number, height: number, round?: number, bevel?: number, thick: number, edge?: number, wall?: number, fit?: number, lip?: number, ring?: number, segments?: number }} options
 * @returns {Solid}
 */
export function lid(options) {
  const {
    width,
    height,
    round = 0,
    bevel = 0,
    thick,
    edge = 0,
    wall,
    fit,
    lip,
    ring,
    segments = 32,
  } = optionsOf('lid', options);
  const o = { width, height, round, bevel, segments };
  sizes('lid', { thick }); // (the plate's depth and slope, by the names the lid was given them)
  atLeast0('lid', { edge });
  slabSizes('lid', { ...o, depth: thick, bottom: edge }, 'edge');
  if (lip != null) atLeast0('lid', { lip });
  if (lip) {
    sizes('lid', { wall, ring });
    atLeast0('lid', { fit });
    if ((wall + fit + ring) * 2 >= Math.min(width, height))
      refuse(
        'shapes.fit',
        `lid: a lip ${ring} mm wide, ${wall + fit} mm in from the edge, leaves no room inside ${width} × ${height} mm`,
        { field: 'ring', got: ring },
      );
  }
  slabFaces('lid', { ...o, bottom: edge }, 'edge');
  const plate = slab({ ...o, depth: thick, bottom: edge });
  if (!lip) return plate;
  const out = inset(o, wall + fit),
    hole = inset(o, wall + fit + ring);
  const band = subtract(rectOutline(out.width, out.height, out), rectOutline(hole.width, hole.height, hole));
  // (a ring too thin to draw leaves nothing to raise)
  const raised = byJscad('ring', ring, () => extrudeLinear({ height: lip }, band));
  // (the lip stands on the plate's back face: the seams round its foot joined, so plate and lip are one closed solid)
  return seal(union(plate, translate([0, 0, thick], raised)));
}

/**
 * A dovetail rail's profile (gap 0) or the slot that takes it (gap > 0), rising from y = 0, flanks at 45 degrees. The
 * slot's flanks stand gap clear of the rail's, measured square to them (so gap × √2 wider each side across), and its
 * top gap above the rail's; it runs on 1 mm below y = 0, so it cuts cleanly out of the face it opens in.
 * @param {{ base: number, height: number, gap?: number }} options
 * @returns {Outline} a JSCAD geom2
 */
export function dovetail(options) {
  const { base, height, gap = 0 } = optionsOf('dovetail', options);
  sizes('dovetail', { base, height });
  atLeast0('dovetail', { gap });
  // the flank x - y = base / 2 moved gap along its normal is x - y = base / 2 + gap √2
  const b = base / 2 + gap * Math.SQRT2,
    y = height + gap,
    t = b + y;
  if (!gap)
    return polygon({
      points: [
        [-b, 0],
        [b, 0],
        [t, y],
        [-t, y],
      ],
    });
  return polygon({
    points: [
      [-b, -1],
      [b, -1],
      [b, 0],
      [t, y],
      [-t, y],
      [-b, 0],
    ],
  });
}

/** A box [x0, x1] × [y0, y1] × [z0, z1] with a 45 degree gabled roof above z1, its ridge along axis ('x' or 'y'). */
export function gabled(x, y, z, axis = 'y') {
  range('gabled', 'x', x);
  range('gabled', 'y', y);
  range('gabled', 'z', z);
  if (axis !== 'x' && axis !== 'y')
    refuse('shapes.input', `gabled: axis is 'x' or 'y', the ridge's direction (got ${axis})`, {
      field: 'axis',
      got: axis,
    });
  const [x0, x1] = x,
    [y0, y1] = y,
    [z0, z1] = z;
  const box = (a0, a1, b0, b1, c0, c1) =>
    translate([(a0 + a1) / 2, (b0 + b1) / 2, (c0 + c1) / 2], cuboid({ size: [a1 - a0, b1 - b0, c1 - c0] }));
  const half = axis === 'y' ? (x1 - x0) / 2 : (y1 - y0) / 2,
    mx = (x0 + x1) / 2,
    my = (y0 + y1) / 2;
  const ridge =
    axis === 'y' ? box(mx - THIN, mx + THIN, y0, y1, z1, z1 + half) : box(x0, x1, my - THIN, my + THIN, z1, z1 + half);
  return hull(box(x0, x1, y0, y1, z0, z1), ridge);
}

/** A square hole size wide turned 45 degrees about axis, through length, centred on 0. */
export function diamond(size, axis = 'y', length = 10) {
  sizes('diamond', { size, length });
  if (axis !== 'x' && axis !== 'y')
    refuse('shapes.input', `diamond: axis is 'x' or 'y' (got ${axis})`, { field: 'axis', got: axis });
  const a = size / Math.SQRT2;
  return axis === 'y'
    ? rotateY(Math.PI / 4, cuboid({ size: [a, length, a] }))
    : rotateX(Math.PI / 4, cuboid({ size: [length, a, a] }));
}

/**
 * Vent slots side by side along x, centred on 0: count of them, width wide, pitch apart, length long in z, depth in y.
 * @param {{ count: number, width: number, pitch: number, length: number, depth: number }} options
 */
export function vents(options) {
  const { count, width, pitch, length, depth } = optionsOf('vents', options);
  if (!(Number.isInteger(count) && count >= 1))
    refuse('shapes.input', `vents: count is a whole number of slots, 1 or more (got ${count})`, {
      field: 'count',
      got: count,
    });
  counts('vents', { count });
  sizes('vents', { width, pitch, length, depth });
  // (slots closer than their width cross: their seams joined)
  return seal(
    union(
      ...Array.from({ length: count }, (_, i) =>
        translate([(i - (count - 1) / 2) * pitch, 0, 0], cuboid({ size: [width, depth, length] })),
      ),
    ),
  );
}

/**
 * The old name of rectOutline, kept for one release (#490): @rulecad/frames' outline gives a profile's section and
 * means another thing, so this one is rectOutline.
 * @deprecated use rectOutline
 */
export const outline = rectOutline;
