// Seats for bought parts: the printed side of a bearing or a shaft, drawn so it prints without supports and says what
// fit it was drawn to. As with the print-aware features, sizes come in from rules: a bearing's from its rule set, the
// fit from the printer's (hole_comp, fit, press, slip), and each cutter starts at a point on a face (at) and goes into
// the material along a direction (into): '+x', '-x', '+y', '-y', '+z' (up from the bed) or '-z' (down from a top face).
//   seatSize(bearing, { fit, lip, printer })        the numbers: the pocket as drawn, its depth, the relief, the fit
//   bearingSeat(bearing, { fit, lip, relief, through, thickness, lead, printer, at, into })   a pocket to subtract, for
//     the outer race
// Going up from the bed (+z) every bore here ends in a 45° cone, never a flat roof; one that goes through runs out of
// the far face (thickness) and past it still ends in a cone, so a thicker part than told gets no roof to bridge.
//   shaftBore(shaft, { fit, across, printer })      the numbers: a bore for a bought shaft, at one of SHAFT_FITS, as drawn
//   plainBearing(shaft, { fit, clearance, length, wall, through, printer, at, into })   a bore to subtract, or with wall a bush to add
//   shaftShoulder(shaft, { shoulder, height, at })  a collar to add to a printed shaft, stood up: flat on top, 45° below
//   clipGroove(shaft, { width, depth, at })         a ring to subtract from a printed shaft, stood up: flat below, sloped above
import jscad from '@jscad/modeling';
import { refuse } from '@rulecad/variables';
import { lathe, teardrop } from './profiles.mjs';
import { seal } from './seal.mjs';
import { counts, optionsOf, placed, point, shown, stepsIn } from './sizes.mjs';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3), as @jscad/modeling's types name it
 */

const { cylinder, cylinderElliptic, cuboid, polygon } = jscad.primitives,
  { translate, rotateX, rotateY, rotateZ } = jscad.transforms;
const { hull } = jscad.hulls,
  { union } = jscad.booleans,
  { extrudeRotate, extrudeLinear } = jscad.extrusions;
const OUT = 0.1,
  TINY = 1e-3,
  EDGE = 0.05,
  SEGMENTS = 64,
  ACROSS = 48; // a teardrop's corners round its 270° of circle: the corners of a whole circle of SEGMENTS
const UP = { '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] };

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
function size(what, name, v, { zero = false } = {}) {
  if (!(typeof v === 'number' && Number.isFinite(v) && (zero ? v >= 0 : v > 0)))
    refuse('shapes.input', `${what}: ${name} is a size ${zero ? 'of 0 mm or more' : 'above 0 mm'} (got ${v})`, {
      field: name,
      got: v,
    });
  return v;
}
// A round cutter from z0 down to z1 (radius r0 to r1), with a 45° ridge on the up side when it goes across a part
function tear(r0, r1, z0, z1, up) {
  const ridge = (r, z) =>
    translate(
      [up[0] * (r * Math.SQRT2 - EDGE / Math.SQRT2), up[1] * (r * Math.SQRT2 - EDGE / Math.SQRT2), z],
      rotateZ(Math.PI / 4, cuboid({ size: [EDGE, EDGE, TINY] })),
    );
  const round =
    r0 === r1
      ? translate([0, 0, (z0 + z1) / 2], cylinder({ radius: r0, height: Math.abs(z0 - z1), segments: SEGMENTS }))
      : translate(
          [0, 0, (z0 + z1) / 2],
          cylinderElliptic({
            height: Math.abs(z0 - z1),
            startRadius: [r1, r1],
            endRadius: [r0, r0],
            segments: SEGMENTS,
          }),
        );
  return up ? hull(round, ridge(r0, z0), ridge(r1, z1)) : round;
}
function printerOf(what, p) {
  if (!p || typeof p !== 'object')
    refuse(
      'shapes.input',
      `${what}: give the printer's rules ({ printer: v.x1c }): the fit is theirs, so there are no numbers here`,
      { field: 'printer', got: p },
    );
  return p;
}
const FITS = ['press', 'slip'];
function bearingOf(what, b) {
  if (!b || typeof b !== 'object')
    refuse('shapes.input', `${what}: give the bearing's rules ({ bore, outer_diameter, width }), not ${b}`, {
      field: 'bearing',
      got: b,
    });
  const outer = b.outer_diameter ?? b.outer,
    bore = size(what, 'bore', b.bore);
  if (!(size(what, 'outer_diameter', outer) > bore))
    refuse('shapes.fit', `${what}: the outer diameter (${outer}) is above the bore (${bore})`, {
      field: 'outer_diameter',
      got: outer,
    });
  return { bore, outer, width: size(what, 'width', b.width) };
}

/**
 * What a seat is drawn to, in numbers. The pocket is the bearing's outside, plus the printer's hole compensation (printed
 * holes come out that much small across), less the press (or plus the slip).
 * @param {{ bore: number, outer_diameter: number, width: number }} bearing from its rule set
 * @param {{ fit?: 'press' | 'slip' | number, lip?: number, printer: { hole_comp: number, press?: number, slip?: number } }} o
 *   fit: a printed clearance across the diameter, or a name for the printer's; lip: how far the ledge reaches in under the
 *   outer race (default a quarter of the race's depth, so it never touches the inner race)
 * @returns {{ pocket: number, depth: number, relief: number, lip: number, fit: string | number, clearance: number, comp: number }}
 *   pocket: the diameter as drawn; relief: the diameter past the ledge; clearance: what's left across it once printed (below 0, a press)
 */
export function seatSize(bearing, o = {}) {
  const { fit = 'press', lip, printer } = optionsOf('seatSize', o);
  const what = 'bearingSeat',
    b = bearingOf(what, bearing),
    p = printerOf(what, printer),
    comp = size(what, 'printer.hole_comp', p.hole_comp, { zero: true });
  let clearance;
  if (Number.isFinite(fit)) clearance = Number(fit);
  else if (fit === 'press') clearance = -size(what, 'printer.press', p.press, { zero: true });
  else if (fit === 'slip') clearance = size(what, 'printer.slip', p.slip, { zero: true });
  else
    refuse('shapes.input', `${what}: fit is ${FITS.join(' or ')}, or a clearance in mm (got ${fit})`, {
      field: 'fit',
      got: fit,
    });
  const radial = (b.outer - b.bore) / 2,
    ledge = lip ?? radial / 4;
  size(what, 'lip', ledge);
  if (ledge > radial / 2)
    refuse(
      'shapes.fit',
      `${what}: a lip of ${ledge} mm reaches the inner race (the races are ${radial} mm deep together: ${radial / 2} mm at most)`,
      { field: 'lip', got: ledge },
    );
  const pocket = b.outer + comp + clearance;
  return {
    pocket: +pocket.toFixed(4),
    depth: b.width,
    relief: +(pocket - 2 * ledge).toFixed(4),
    lip: ledge,
    fit,
    clearance,
    comp,
  };
}

/**
 * A pocket for a ball bearing's outer race, to subtract: the fit from the printer's rules, a ledge to stop against, and
 * a relief past it so the inner race runs free. Going down from a top face (-z) the ledge is flat; going up from the bed
 * (+z) it is a 45° cone that takes the race on its corner; across a part (±x, ±y) the pocket has a teardrop's 45° roof.
 * @param {{ bore: number, outer_diameter: number, width: number }} bearing
 * @param {{ fit?: 'press' | 'slip' | number, lip?: number, relief?: number, through?: boolean, thickness?: number, lead?: number, printer: object, at?: number[], into?: string }} o
 *   relief: how far past the ledge (mm); through: run the relief out of the far face; thickness: with through, the
 *   part's thickness along the seat, from the face it opens on (default the seat's depth and the relief); going up from
 *   the bed the relief ends in a 45° cone, past the far face when it goes through; lead: the lead-in chamfer at the mouth (none across a part, where its top half would overhang)
 * @returns {Solid & { seat: ReturnType<typeof seatSize> }} a JSCAD geom3 to subtract, with .seat holding seatSize's numbers
 */
export function bearingSeat(bearing, o = {}) {
  const {
    fit = 'press',
    lip,
    relief = 1,
    through = false,
    thickness,
    into = '-z',
    lead = UP[into] ? 0 : 0.4,
    printer,
    at = [0, 0, 0],
  } = optionsOf('bearingSeat', o);
  const what = 'bearingSeat',
    s = seatSize(bearing, { fit, lip, printer });
  size(what, 'relief', relief);
  size(what, 'lead', lead, { zero: true });
  // through: the relief runs out of the far face, the part's thickness from the face the seat opens on (default the
  // seat and the relief, as before: D + relief)
  if (thickness != null) {
    if (!through)
      refuse('shapes.input', `${what}: thickness is for a seat that goes through ({ through: true })`, {
        field: 'thickness',
        got: thickness,
      });
    size(what, 'thickness', thickness);
    if (thickness <= s.depth)
      refuse('shapes.fit', `${what}: a part ${thickness} mm thick has no room past a seat ${s.depth} mm deep`, {
        field: 'thickness',
        got: thickness,
      });
  }
  const R = s.pocket / 2,
    r = s.relief / 2,
    up = UP[into] ?? null,
    D = s.depth,
    past = (through ? (thickness ?? D + relief) : D + relief) + (through ? OUT : 0);
  if (up) {
    // across a part, every section a teardrop with its 45° roof: one outline, the mouth, the pocket, the ledge and the
    // relief, drawn as one closed solid (no seams between pieces for a boolean to leave open)
    const rings = [
      ...(lead
        ? [
            [R + lead, OUT],
            [R + lead, 0],
            [R, -lead],
          ]
        : [[R, OUT]]),
      [R, -D],
      [r, -D],
      [r, -past],
    ];
    return Object.assign(along(teardrop(rings, up, ACROSS), into, at), { seat: s });
  }
  // Going up or down, one profile turned about the axis: no seams between the steps for a boolean to leak at
  const mouth = lead
      ? [
          [R + lead, OUT],
          [R + lead, 0],
          [R, -lead],
        ]
      : [[R, OUT]],
    z0 = -D,
    // going up from the bed, through: the relief runs out of the far face (and on past its 45° step, where the part is
    // thinner than the seat and the step), then ends in a 45° cone, so a part thicker than told gets no flat roof
    floor = Math.min(-past, z0 - (R - r) - OUT);
  const inner =
    into === '+z'
      ? through
        ? [
            [R, z0],
            [r, z0 - (R - r)],
            [r, floor],
            [TINY, floor - (r - TINY)],
          ]
        : [
            [R, z0],
            [TINY, z0 - (R - TINY)],
          ]
      : [
          [R, z0],
          [r, z0],
          [r, -past],
        ];
  const pts = [[0, OUT], ...mouth, ...inner, [0, inner.at(-1)[1]]].reverse();
  const turned = extrudeRotate({ segments: SEGMENTS }, polygon({ points: pts }));
  const g = along(turned, into, at);
  return Object.assign(g, { seat: s });
}

/**
 * The fits a printed bore takes on a bought shaft (a motor's D-shaft, a pulley's, an axle), each side of the shaft, as
 * drawn before the printer's hole compensation is added. `run`, for a part that turns on the shaft, is the printer's own
 * `fit` each side, so it has no figure here.
 * @type {Record<'slide' | 'press', { value: number, unit: string, rule: string, kind: string, source: string, checked: string }>}
 */
export const SHAFT_FITS = {
  slide: {
    value: 0.05,
    unit: 'mm',
    rule: "Gap each side of a shaft in its bore, with the printed hole's shrinkage allowed for, so it slides on and no more: a 5 mm D-shaft slides comfortably in a bore drawn 5.2 mm (0.05 each side and hole_comp 0.1), is tight in 5.1 mm and will not go in 5.0 mm",
    kind: 'measured',
    source: 'fit bar row 2, examples/bench/projects/benchmarks/MEASURE.md row 3, PLA on the X1C',
    checked: '2026-11-10',
  },
  press: {
    value: -0.02,
    unit: 'mm',
    rule: "Each side of a shaft in a press-fit bore as printed: a hair tight, 0.8% strain on a 5 mm shaft, well inside what PLA stretches to before it cracks. A D flat does the driving. A bore drawn 5.06 mm for a 5 mm shaft falls between the fit bar's 5.1 mm (tight) and 5.0 mm (too tight)",
    kind: 'estimate',
    source:
      "A reasoned guess, between the fit bar's tight and too tight bores (examples/bench/projects/benchmarks/MEASURE.md row 3); not yet pressed and turned under load",
    checked: '2026-11-10',
  },
};
const SHAFT_FIT_NAMES = ['slide', 'press', 'run'];

/**
 * The bore a printed part takes for a bought shaft, in numbers: the one place every shaft bore in the kit reads its fit
 * from (a motor's bore in @rulecad/motors, pulleyBore, plainBearing). The bore as drawn is the shaft, plus the fit each
 * side, plus the printer's hole compensation (printed holes come out that much small across; below 0 for a printer
 * whose holes come out large).
 * @param {number} shaft diameter
 * @param {{ fit?: 'slide' | 'press' | 'run' | number, across?: number, printer: { hole_comp: number, fit?: number }, what?: string }} o
 *   fit: one of SHAFT_FITS, run (the printer's fit each side, for a part that turns on the shaft), or a gap each side
 *   in mm (below 0, a press); across: a D-shaft's width across its flat, to have the flat's line as drawn as well;
 *   what: the name a message starts with (a caller's own, such as a motor's bore)
 * @returns {{ diameter: number, across?: number, each: number, comp: number, fit: string | number, kind: string }}
 *   each: the gap each side as drawn, before hole_comp; kind: how far that gap is trusted (measured, estimate, the
 *   derived for run, from the printer's rule; given for a number)
 */
export function shaftBore(shaft, o = {}) {
  const { fit = 'slide', across, printer, what = 'shaftBore' } = optionsOf('shaftBore', o);
  const p = printerOf(what, printer);
  size(what, 'shaft', shaft);
  // hole_comp may be below 0 here, for a printer whose holes come out large: motors' bore has always taken one
  const comp = p.hole_comp;
  if (!(typeof comp === 'number' && Number.isFinite(comp)))
    refuse(
      'shapes.input',
      `${what}: printer.hole_comp is a number of mm, how much smaller across a printed hole comes out (got ${comp})`,
      { field: 'printer.hole_comp', got: comp },
    );
  let each, kind;
  if (typeof fit === 'number') {
    if (!Number.isFinite(fit) || 2 * fit + comp <= -shaft)
      refuse(
        Number.isFinite(fit) ? 'shapes.fit' : 'shapes.input',
        `${what}: a fit of ${fit} mm each side${comp < 0 ? ` and hole_comp ${comp}` : ''} leaves no bore for a ${shaft} mm shaft`,
        { field: 'fit', got: fit },
      );
    each = fit;
    kind = 'given';
  } else if (fit === 'run') {
    each = size(what, 'printer.fit', p.fit);
    kind = 'derived';
  } else if (typeof fit === 'string' && Object.hasOwn(SHAFT_FITS, fit)) {
    each = SHAFT_FITS[fit].value;
    kind = SHAFT_FITS[fit].kind;
  } else
    refuse('shapes.input', `${what}: fit is ${SHAFT_FIT_NAMES.join(', ')}, or a gap each side in mm (got ${fit})`, {
      field: 'fit',
      got: fit,
    });
  const out = { diameter: +(shaft + 2 * each + comp).toFixed(4), each, comp, fit, kind };
  if (!(out.diameter > 0))
    refuse('shapes.fit', `${what}: hole_comp ${comp} leaves no bore for a ${shaft} mm shaft at ${fit}`, {
      field: 'printer.hole_comp',
      got: comp,
    });
  if (across != null) {
    if (size(what, 'across', across) > shaft)
      refuse('shapes.fit', `${what}: across the flat (${across}) is at most the shaft's diameter, ${shaft} mm`, {
        field: 'across',
        got: across,
      });
    out.across = +(across + 2 * each + comp).toFixed(4);
  }
  return out;
}

/**
 * A plain bearing for a shaft, where a ball bearing is more than the load needs. Its bore is shaftBore's: the shaft plus
 * the fit each side, plus the printer's hole compensation. As a bore to subtract; given a wall, a bush standing up from
 * z = 0 to add (a tube lying down wouldn't print round). Going up from the bed (+z) the bore ends in a 45° cone, past
 * its length when it goes through (length is then the part's thickness).
 * @param {number} shaft diameter
 * @param {{ fit?: 'run' | 'slide' | 'press' | number, clearance?: number, length: number, wall?: number, through?: boolean, printer: object, at?: number[], into?: string, what?: string }} o
 *   fit: as shaftBore (default run, the printer's fit each side, as a bearing turns on its shaft); clearance: a gap each
 *   side in mm, the same as a number for fit; what: the name a message starts with
 * @returns {Solid & { bore: number, clearance: number, fit: string | number, kind: string }} a JSCAD geom3, with .bore the diameter as drawn and .clearance each side
 */
export function plainBearing(shaft, o = {}) {
  const {
    fit,
    clearance,
    length,
    wall,
    through = false,
    printer,
    at = [0, 0, 0],
    into = '-z',
    what = 'plainBearing',
  } = optionsOf('plainBearing', o);
  printerOf(what, printer);
  size(what, 'shaft', shaft);
  size(what, 'length', length);
  if (clearance != null && fit != null)
    refuse('shapes.input', `${what}: give fit or clearance, not both: a clearance is a fit in mm each side`, {
      field: 'clearance',
      got: clearance,
    });
  if (clearance != null) size(what, 'clearance', clearance);
  const b = shaftBore(shaft, { fit: clearance ?? fit ?? 'run', printer, what }),
    bore = b.diameter,
    gap = b.each;
  if (wall == null) {
    const end = -length - (through ? OUT : 0),
      r = bore / 2;
    // going up from the bed the bore ends in a 45° cone, past the far face when it goes through, so it never ends in a
    // flat roof as wide as the bore
    const g =
      into === '+z'
        ? extrudeRotate(
            { segments: SEGMENTS },
            polygon({
              points: [
                [0, OUT],
                [r, OUT],
                [r, end],
                [TINY, end - (r - TINY)],
                [0, end - (r - TINY)],
              ].reverse(),
            }),
          )
        : tear(r, r, OUT, end, UP[into] ?? null);
    return Object.assign(along(g, into, at), { bore, clearance: gap, fit: b.fit, kind: b.kind });
  }
  size(what, 'wall', wall);
  if (UP[into])
    refuse(
      'shapes.input',
      `${what}: a bush with a wall prints standing up (into +z or -z): a tube on its side wouldn't print round. Bore across a part with no wall instead`,
      { field: 'into', got: into },
    );
  const outer = bore / 2 + wall,
    inner = bore / 2,
    chamfer = Math.min(0.4, wall / 2);
  const g = extrudeRotate(
    { segments: SEGMENTS },
    polygon({
      points: [
        [inner + chamfer, 0],
        [outer - chamfer, 0],
        [outer, chamfer],
        [outer, length],
        [inner, length],
        [inner, chamfer],
      ],
    }),
  );
  return Object.assign(placed(at, g), { bore, clearance: gap, fit: b.fit, kind: b.kind });
}

/**
 * A collar on a printed shaft, to add, stood up as it prints: a flat top for a bearing's inner race to stop against, and
 * a 45° underside so it starts from the shaft with nothing hanging.
 * @param {number} shaft diameter @param {{ shoulder: number, height: number, at?: number[] }} o shoulder: the collar's diameter;
 *   height: from where it leaves the shaft to its flat top; at: the point on the shaft's axis at its top
 * @returns {Solid} a JSCAD geom3 to add
 */
export function shaftShoulder(shaft, o = {}) {
  const { shoulder, height, at = [0, 0, 0] } = optionsOf('shaftShoulder', o);
  const what = 'shaftShoulder',
    a = size(what, 'shaft', shaft) / 2,
    b = size(what, 'shoulder', shoulder) / 2;
  size(what, 'height', height);
  if (b <= a)
    refuse('shapes.fit', `${what}: the shoulder (${shoulder}) stands proud of the shaft (${shaft})`, {
      field: 'shoulder',
      got: shoulder,
    });
  if (height < b - a)
    refuse(
      'shapes.fit',
      `${what}: a ${shoulder} mm collar on a ${shaft} mm shaft is ${b - a} mm of 45° underside, and ${height} mm isn't enough to draw it`,
      { field: 'height', got: height },
    );
  // the solid runs in to the axis, so it joins the shaft whatever the shaft is drawn as
  return placed(
    at,
    extrudeRotate(
      { segments: SEGMENTS },
      polygon({
        points: [
          [0, -height],
          [a - TINY, -height],
          [b, -height + (b - a) + TINY],
          [b, 0],
          [0, 0],
        ],
      }),
    ),
  );
}

/**
 * A groove round a printed shaft for a circlip or a printed clip, to subtract, stood up as it prints: a flat lower face
 * for the clip to bear on, a sloped upper face so nothing bridges.
 * @param {number} shaft diameter @param {{ width: number, depth: number, at?: number[] }} o width: of the flat part;
 *   depth: into the shaft each side; at: the point on the axis at the flat lower face
 * @returns {Solid & { root: number }} a JSCAD geom3 to subtract, with .root the diameter at the groove's root
 */
export function clipGroove(shaft, o = {}) {
  const { width, depth, at = [0, 0, 0] } = optionsOf('clipGroove', o);
  const what = 'clipGroove',
    R = size(what, 'shaft', shaft) / 2;
  size(what, 'width', width);
  size(what, 'depth', depth);
  if (depth >= R / 2)
    refuse(
      'shapes.fit',
      `${what}: a groove ${depth} mm deep leaves too little of a ${shaft} mm shaft (under ${R / 2} mm)`,
      { field: 'depth', got: depth },
    );
  const r = R - depth,
    over = R + 1,
    rise = 1.2 * (over - r);
  // The upper face is a little steeper than 45° (a slope of exactly the limit is an overhang by a hair, sliced). The
  // cutter's outside runs 1 mm past the shaft, with its slope carried on so the face is one line
  const g = extrudeRotate(
    { segments: SEGMENTS },
    polygon({
      points: [
        [r, 0],
        [over, 0],
        [over, width + rise],
        [r, width],
      ],
    }),
  );
  return Object.assign(placed(at, g), { root: 2 * r });
}

/**
 * A pocket for a linear bearing's outside (an LM8UU), to subtract: a straight press or slip for its whole length, and on
 * through for the rod. Stood up (±z) or across (±x, ±y), with a teardrop's roof when across.
 * @param {{ outer_diameter: number, length: number, bore: number }} bearing
 * @param {{ fit?: 'press' | 'slip' | number, clearance?: number, through?: boolean, thickness?: number, printer: object, at?: number[], into?: string }} o clearance: round the rod, each side;
 *   through: the rod's hole runs out of the far face; thickness: with through, the part's thickness along the pocket,
 *   from the face it opens on (default the pocket and 2 mm, or going up from the bed the pocket and its 45° step in to
 *   the rod); going up from the bed the rod's hole ends in a 45° cone, past the far face when it goes through
 * @returns {Solid & { pocket: number, clearance: number }} a JSCAD geom3 to subtract, with .pocket the diameter as drawn
 */
export function lm8uuPocket(bearing, o = {}) {
  const {
    fit = 'press',
    clearance = 1,
    through = false,
    thickness,
    printer,
    at = [0, 0, 0],
    into = '-z',
  } = optionsOf('lm8uuPocket', o);
  const what = 'lm8uuPocket',
    p = printerOf(what, printer),
    L = size(what, 'length', bearing?.length),
    round = size(what, 'clearance', clearance, { zero: true }),
    s = seatSize(
      { bore: bearing?.bore, outer_diameter: bearing?.outer_diameter, width: L },
      { fit, printer: p, lip: 0.01 },
    ),
    up = UP[into] ?? null,
    R = s.pocket / 2,
    rod = bearing.bore / 2 + round,
    // going up from the bed, the pocket steps in to the rod at 45°
    rise = into === '+z' ? R - rod : 0;
  if (thickness != null) {
    if (!through)
      refuse('shapes.input', `${what}: thickness is for a pocket that goes through ({ through: true })`, {
        field: 'thickness',
        got: thickness,
      });
    size(what, 'thickness', thickness);
    if (thickness <= L + rise)
      refuse(
        'shapes.fit',
        `${what}: a part ${thickness} mm thick has no room past the bearing's ${+(L + rise).toFixed(3)} mm` +
          (rise ? ' and the 45° step in to the rod' : ''),
        { field: 'thickness', got: thickness },
      );
  }
  // where the rod's hole ends: 2 mm past the pocket (and its step), or with through out of the far face (thickness,
  // default as far as the pocket and its step)
  const end = through ? (thickness ?? L + (rise || 2)) + OUT : L + rise + 2;
  if (into === '+z') {
    // one profile turned about the axis: the pocket, the 45° step in to the rod, the rod's hole, and a 45° cone at its
    // end (past the far face when it goes through), so nothing ends in a flat roof
    const g = extrudeRotate(
      { segments: SEGMENTS },
      polygon({
        points: [
          [0, OUT],
          [R, OUT],
          [R, -L],
          [rod, -L - rise],
          [rod, -end],
          [TINY, -end - (rod - TINY)],
          [0, -end - (rod - TINY)],
        ].reverse(),
      }),
    );
    return Object.assign(along(g, into, at), { pocket: s.pocket, clearance: s.clearance });
  }
  // otherwise one outline, the pocket, a flat step and the rod's way on, drawn as one closed solid (across a part
  // every section a teardrop with its 45° roof)
  const rings = [
    [R, OUT],
    [R, -L],
    [rod, -L],
    [rod, -end],
  ];
  return Object.assign(along(up ? teardrop(rings, up, ACROSS) : lathe(rings, SEGMENTS), into, at), {
    pocket: s.pocket,
    clearance: s.clearance,
  });
}

// The screws' holes for a bought part held by screws, as drawn: given (from fixings, already compensated), or the part's
// own figure plus the printer's hole_comp. No screw size lives here, so with neither it is refused by name
function screwHole(what, given, part, comp) {
  if (given != null) return size(what, 'hole', given);
  const own = part.hole_diameter ?? part.mount_hole_diameter;
  if (own == null)
    refuse(
      'shapes.input',
      `${what}: give the screws' hole as drawn ({ hole: fixings.holeModel('M3', { printer }).diameter }), or the part's own hole_diameter: there is no screw size here`,
      { field: 'hole', got: given },
    );
  return size(what, 'hole_diameter', own) + comp;
}

// A clearance given in mm (below 0, a press), or none given
function clearanceOf(what, fit) {
  if (fit != null && !Number.isFinite(fit))
    refuse('shapes.input', `${what}: fit is the clearance across the flange, a number of mm (got ${shown(fit)})`, {
      field: 'fit',
      got: fit,
    });
  return fit;
}

/**
 * A pocket for a lead-screw nut, to subtract: its flange let in from a face, its body on through, and holes for the
 * screws that hold it, on their circle. Goes down from a top face; the flange sits flush. The screws' holes come in as
 * plain figures, as everything here does: `hole`, the hole as drawn (a hole from @rulecad/fixings, whose diameter
 * already has the printer's compensation in it: `fixings.holeModel('M3', { printer }).diameter`), or else the nut's
 * own `hole_diameter` (or `mount_hole_diameter`, as its rule set names it), to which the printer's `hole_comp` is
 * added. With neither, it is refused: there is no screw size here.
 * @param {{ flange_diameter: number, flange_thickness?: number, flange_width?: number, body_diameter: number, length: number, hole_circle: number, hole_count: number, hole_diameter?: number, mount_hole_diameter?: number }} nut
 *   from its rule set; flange_width is the rule set's name for flange_thickness
 * @param {{ fit?: number, hole?: number, printer: object, at?: number[], depth?: number }} o fit: clearance across the flange (default the printer's fit, each side);
 *   hole: the screws' holes as drawn, in mm
 * @returns {Solid & { flange: number, body: number, hole: number }} a JSCAD geom3 to subtract, with .flange and .body the diameters as drawn, and .hole the screws' holes as drawn
 */
export function nutTrapCut(nut, o = {}) {
  const { fit, hole: hole_, printer, at = [0, 0, 0], depth } = optionsOf('nutTrapCut', o);
  const what = 'nutTrapCut',
    p = printerOf(what, printer),
    comp = size(what, 'printer.hole_comp', p.hole_comp, { zero: true }),
    gap = clearanceOf(what, fit) ?? 2 * size(what, 'printer.fit', p.fit),
    flange = size(what, 'flange_diameter', nut?.flange_diameter),
    body = size(what, 'body_diameter', nut.body_diameter),
    length = size(what, 'length', nut.length),
    circle = size(what, 'hole_circle', nut.hole_circle),
    n = nut.hole_count;
  counts(what, { hole_count: n });
  const hole = screwHole(what, hole_, nut, comp);
  const flat = nut.flange_thickness != null ? 'flange_thickness' : 'flange_width',
    t = size(what, flat, nut[flat] ?? 3.5, { zero: true }),
    D = size(what, 'depth', depth ?? length, { zero: true }),
    r = (body + comp + gap) / 2,
    R = (flange + comp + gap) / 2;
  if (circle / 2 + (hole - comp) / 2 > R + 0.01 || circle / 2 - (hole - comp) / 2 < r)
    refuse(
      'shapes.fit',
      `nutTrapCut: holes on a ${circle} mm circle don't fall between the ${body} mm body and the ${flange} mm flange`,
      { field: 'hole_circle', got: circle },
    );
  const cuts = [tear(R, R, OUT, -t), tear(r, r, -t + EDGE, -D - OUT)],
    holes = Array.from({ length: n }, (_, i) => {
      const a = (i * 2 * Math.PI) / n;
      return translate(
        [(circle / 2) * Math.cos(a), (circle / 2) * Math.sin(a), 0],
        tear(hole / 2, hole / 2, 0, -D - OUT),
      );
    });
  // (the screws' holes cross the flange's floor and may graze the body: the seams the union leaves there are joined, so
  // the trap is one closed solid)
  return Object.assign(placed(at, seal(union(...cuts, ...holes))), { flange: 2 * R, body: 2 * r, hole });
}

/**
 * A bore for a pulley on a stepper's round shaft (no flat: a pulley's grub screw bears on the shaft), or a plain idler's
 * axle, to subtract. A pass-through with a chamfered mouth. Its fit is shaftBore's slide, measured on a 5 mm shaft, the
 * same as a motor's bore: a 5 mm bore is drawn 5.2 mm on the X1C.
 * @param {{ bore: number }} pulley @param {{ length: number, fit?: 'slide' | 'run' | 'press' | number, printer: object, at?: number[], into?: string, through?: boolean }} o
 *   fit: as shaftBore (default slide); run, for an idler that turns on its axle
 * @returns {Solid & { bore: number, clearance: number }} a JSCAD geom3 to subtract, with .bore the diameter as drawn and .clearance each side
 */
export function pulleyBore(pulley, o = {}) {
  const { length, fit = 'slide', printer, at = [0, 0, 0], into = '-z', through = false } = optionsOf('pulleyBore', o);
  return plainBearing(size('pulleyBore', 'bore', pulley?.bore), {
    length,
    fit,
    printer,
    at,
    into,
    through,
    what: 'pulleyBore',
  });
}

/**
 * A comb that grips a GT2 belt, to add: teeth of the belt's pitch on a block, the belt pressed in face first and held by
 * a plain cover. Printed teeth up, so nothing overhangs.
 * @param {{ pitch: number, width: number }} belt @param {{ length: number, height: number, wall: number, at?: number[] }} o
 * @returns {Solid} a JSCAD geom3 to add, x along the belt, z up
 */
export function beltComb(belt, o = {}) {
  const { length, height, wall, at = [0, 0, 0] } = optionsOf('beltComb', o);
  const what = 'beltComb',
    pitch = size(what, 'pitch', belt?.pitch),
    width = size(what, 'width', belt.width);
  size(what, 'length', length);
  size(what, 'height', height);
  size(what, 'wall', wall);
  point(what, at, 3);
  // The comb's side view, the block and its teeth, as one outline pushed out across the belt: one closed solid, with
  // no seams where a union of blocks would leave them
  const count = stepsIn(what, 'pitch', pitch, length),
    tooth = pitch * 0.45,
    across = width + 2 * wall,
    top = [];
  for (let i = count - 1; i >= 0; i--) {
    const x = -length / 2 + pitch * (i + 0.5);
    top.push(
      [x + tooth / 2, height],
      [x + tooth / 2, height + 0.75],
      [x - tooth / 2, height + 0.75],
      [x - tooth / 2, height],
    );
  }
  const side = polygon({
    points: [[-length / 2, 0], [length / 2, 0], [length / 2, height], ...top, [-length / 2, height]],
  });
  // drawn in x and z, pushed out along y: turned a quarter about x, it runs from -across to 0 in y, so moved half back
  return translate([at[0], at[1] + across / 2, at[2]], rotateX(Math.PI / 2, extrudeLinear({ height: across }, side)));
}

/**
 * The old name of nutTrapCut, kept for one release (#490): @rulecad/fixings' nutTrap takes a thread by name and means
 * another thing, so this one is nutTrapCut. (A lead-screw nut's pocket, flange and all.)
 * @deprecated use nutTrapCut
 */
export const nutTrap = nutTrapCut;

/**
 * The old name of beltComb, kept for one release (#490): @rulecad/frames' beltClamp draws a belt clamp from its
 * model (beltClampModel) and means another thing, so this one is beltComb.
 * @deprecated use beltComb
 */
export const beltClamp = beltComb;
