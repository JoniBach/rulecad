// Pins: what holds two printed parts together with no thread. A snap pin, a printed peg split down its middle with a
// barb at its tip, clicks through a hole and holds; a plain pin, a bought steel dowel, a cut length of filament or a
// printed peg, is pressed into its hole (it grips) or slides in it (it turns, a hinge pin). Each is a model by name
// (pinModel: 'snap pin 4x6', 'dowel 3x12', 'filament pin 1.75x12', 'printed pin 4x10'), its hole's fit read from the
// printer's rules, its mass, what it carries in shear and what the printed hole takes in bearing, and for a snap pin
// the force to push it in and pull it out. pinHole is the hole to subtract, pin the pin's solid. snapPin, snapSocket
// and snapPinModel draw and size a snap pin from plain figures, as @rulecad/flexures has drawn them since 0.5 (it
// re-exports them from here). Units: mm, N, MPa, grams.
import jscad from '@jscad/modeling';
import { teardropHole, seal } from '@rulecad/shapes';
import pinSet from '@rulecad/rules/pins.mjs';
import { DEFAULTS, printerOf, rest, finding, positive, oneOf, isNum, shown, mm, r3 } from './model.mjs';
import { along, bore, lathe, LIGHT } from './draw.mjs';
import { directionOf, pointOf, optionsOf, said } from './holes.mjs';
import { materialOf, weakest } from './strength.mjs';
import { n1, n2, refuse, rethrowUnloaded } from './util.mjs';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3)
 */

const { cuboid, cylinder } = jscad.primitives;
const { union, subtract } = jscad.booleans;
const block = (x, y, z, size) => cuboid({ center: [x, y, z], size });
const n4 = (x) => +x.toFixed(4);
const PINS = pinSet.rules;

// ---------- a snap pin from plain figures (as @rulecad/flexures drew it) ----------
// A snap pin stands on a foot FOOT mm thick. Its slot ends ROOT mm above the foot unless given, as the holds coupon's
// pins have it (the launcher's printed pins 0.8 mm): solid plastic across the shaft there joins the two halves, and
// each bends as a springy arm from there to the barb's widest point, where the hole's edge pushes it in. A slot that
// ran into the foot would leave the halves joined only by the foot's rim either side of the cut.
const FOOT = 2,
  ROOT = 1;
// A snap pin's heights from its figures: the barb's back (fall) and lead (rise); where the barb starts (z0, the top of
// the shaft) and the tip (top), given the shaft's length; the slot (its default given the length); and the arm each
// half bends over, from the slot's end to the barb's widest point (slot less the lead's rise, whatever the length).
// A slot into the foot, or one that stops inside the barb, is refused by name.
function snapShape(what, { diameter: d, length: L, lip, slot, lead, back }) {
  const r = d / 2,
    fall = back >= 90 ? 0 : lip / Math.tan((back * Math.PI) / 180),
    rise = (r + lip) / Math.tan((lead * Math.PI) / 180);
  const z0 = L == null ? null : FOOT + L,
    top = z0 == null ? null : z0 + fall + rise;
  if (slot == null && top == null)
    refuse(
      'fixings.input',
      `${what}: give the shaft's length (length) or the slot's (slot): the slot ends ${mm(ROOT)} mm above the foot ` +
        'unless it is given, and the halves bend from where it ends',
      { field: 'input' },
    );
  const s = slot ?? top - FOOT - ROOT;
  if (top != null && top - s < FOOT - 1e-9)
    refuse(
      'fixings.fit',
      `${what}: the slot is ${mm(n2(s))} mm long, and the pin is ${mm(n2(top))} mm tall with a ${mm(FOOT)} mm foot: ` +
        `it runs into the foot, and the halves would be joined only by the foot's rim either side of the cut. ` +
        `Give a slot of at most ${mm(n2(top - FOOT))} mm (it then ends at the foot's top), or leave it out for one ` +
        `that ends ${mm(ROOT)} mm above the foot`,
      { field: 'sizes' },
    );
  if (s <= rise + 1e-9)
    refuse(
      'fixings.fit',
      `${what}: the slot is ${mm(n2(s))} mm long, and the barb's lead is ${mm(n2(rise))} mm from the tip: it stops ` +
        `inside the barb, so the halves cannot close. Give a slot longer than ${mm(n2(rise))} mm`,
      { field: 'sizes' },
    );
  return { fall, rise, z0, top, slot: s, arm: s - rise, root: top == null ? null : top - s - FOOT };
}

/**
 * A snap pin: a peg with a barbed, slotted head that pushes into a hole and clicks behind it, its two halves bending
 * inward as cantilevers on the way through. Printed standing up: the barb's lead is a cone and its back a 45°
 * chamfer by default, so nothing overhangs past the printer's limit; a square back (back 90) holds for good but
 * overhangs by the lip. The slot stops above the foot, so a solid root joins the halves. The halves are modelled as
 * snap hooks from that root to the barb's widest point, the peg's half-thickness and four fifths of its diameter
 * wide (a half-round's worth), with the lip as the undercut. It only draws: nothing here checks that the halves bend
 * within what the plastic takes, so a pin that would break as it goes in is drawn all the same. Check one with
 * snapPinModel (its strain at the lip, against the plastic's) or pinModel by name, which holds it to
 * fixings.snap_pin_brief (pin.strain); in a rulecad design, cad check does so for each pin drawn through v.fixings or
 * v.flexures.
 * @param {{ diameter: number, length: number, lip?: number, slot?: number, gap?: number, lead?: number, back?: number,
 * head?: number }} p
 *   diameter: the peg's; length: the shaft below the barb; lip: the barb's overhang (default 0.4); slot: the split's
 *   length down from the tip (default: to 1 mm above the 2 mm foot; one that runs into the foot is refused); gap:
 *   the split's width (default 1); lead: the tip cone's angle from the axis, degrees (default 45); back: the barb's
 *   back angle (default 45); head: a flange at the foot, its radius past the peg (default diameter / 2)
 * @param {{ union: Function, subtract: Function }} [ops] the booleans to build it with: a design's v.ops, so a design
 * on
 *   Manifold gets its pin cut by Manifold (JSCAD's own seams are joined, so either way it is a closed solid)
 * @returns {Solid} a JSCAD geom3 standing on its foot at z = 0
 */
export function snapPin(p, ops = { union, subtract }) {
  const { diameter: d, length: L, lip = 0.4, slot, gap = 1, lead = 45, back = 45, head } = pinSizes('snapPin', p);
  const r = d / 2,
    flange = head ?? r,
    seg = 48;
  const { fall, z0, top, slot: s } = snapShape('snapPin', { diameter: d, length: L, lip, slot, lead, back });
  // the foot, the shaft, the barb's back and its lead to the tip, as one outline turned about the axis: one closed
  // solid, with no seams between pieces (a square back, 90, is a flat step out to the lip)
  const peg = lathe(
    [
      [0, 0],
      [r + flange, 0],
      [r + flange, FOOT],
      [r, FOOT],
      [r, z0],
      [r + lip, z0 + fall],
      [0.01, top],
      [0, top],
    ],
    seg,
  );
  // the split, from the root up through the tip (and past it, so the cut is clean)
  const split = block(0, 0, top - s / 2 + 1, [2 * (r + lip) + 2, gap, s + 2]);
  // (the split's seams, which JSCAD's subtract leaves open, joined: a closed solid whichever ops cut it)
  const cut = ops.subtract(peg, split);
  return jscad.geometries.geom3.isA(cut) ? seal(cut) : cut;
}
/**
 * The socket for a snap pin: a block with a hole the peg's diameter plus the clearance, through it, so the barb
 * clicks out on the far side.
 * @param {{ diameter: number, depth: number, clearance?: number, wall?: number }} p depth: the block's thickness along
 *   the pin (the shaft's length, so the barb clears); clearance: round the peg, each side (default the X1C's
 *   snap_clearance, 0.05, measured); wall: round the hole (default 3)
 * @returns {Solid} a JSCAD geom3
 */
export function snapSocket(p) {
  const what = 'snapSocket';
  sized(what, p, '{ diameter: 3, depth: 6 }');
  const { diameter: d, depth, clearance = printerOf(what).n('snap_clearance'), wall = 3 } = p;
  above(what, 'diameter', d);
  above(what, 'depth', depth);
  above(what, 'wall', wall);
  if (!(isNum(clearance) && clearance >= 0))
    refuse('fixings.input', `${what}: clearance is round the peg, each side, 0 mm or more (got ${shown(clearance)})`, {
      field: 'clearance',
      got: clearance,
    });
  const Ro = d / 2 + clearance + wall;
  return seal(
    subtract(
      block(0, 0, depth / 2, [2 * Ro, 2 * Ro, depth]),
      cylinder({ radius: d / 2 + clearance, height: depth + 2, center: [0, 0, depth / 2], segments: 48 }),
    ),
  );
}

// One half of a snap pin as a snap hook: a cantilever of length L, thickness t and width w, deflected by the undercut
// y on the way in. Stiffness E w t³ / 4L³ (3EI/L³); the strain at its root for a travel δ is 3tδ / 2L²; the force
// along the push over a face at α from the beam W = P (μ + tan α) / (1 − μ tan α), Infinity where the face is square
// or friction locks it (the BASF and Bayer snap-fit design guides); a hair under 1 locks too, as tan 45° comes out
// under 1
function snapHalf({ length: L, thickness: t, width: w, undercut: y, lead, back }, E, mu) {
  const stiffness = (E * w * t ** 3) / (4 * L ** 3),
    strain = (dd) => (3 * t * dd) / (2 * L * L),
    travel = (e) => (2 * L * L * e) / (3 * t);
  const P = stiffness * y,
    push = (deg) => {
      const tan = tanOf(deg);
      return deg >= 90 || mu * tan >= 1 - 1e-9 ? Infinity : (P * (mu + tan)) / (1 - mu * tan);
    };
  return {
    stiffness,
    strain,
    travel,
    stress: (dd) => E * strain(dd),
    force: P,
    insertion: push(lead),
    removal: push(back),
    holds: !Number.isFinite(push(back)),
    undercut: (e) => travel(e),
  };
}
// The most friction printed plastic shows on itself (0.2 to 0.6), as FRICTION_MOST in @rulecad/flexures has it for a
// snap hook: past it pinModel warns
const FRICTION_MOST = 0.6;
// The friction a snap pin is given: 0.3 where none is, and refused by name where it is not a number of 0 or more. NaN
// is not past FRICTION_MOST either, and made every force NaN, which was read as a
// barb that holds for good (issue #1003)
const frictionOf = (what, friction) => {
  const mu = friction ?? 0.3;
  if (!(isNum(mu) && mu >= 0))
    refuse('fixings.input', `${what}: friction is μ between barb and hole, a number of 0 or more (got ${shown(mu)})`, {
      field: 'friction',
      got: mu,
    });
  return mu;
};
// A snap pin's forces in words. A square face holds by its shape; a sloped one that no force slides over (μ tan α is 1
// or more) is held by friction alone, which wears, creeps and comes off with grease
const snapForces = (sm, sp, mu) => {
  const locks = (end, deg) => `friction locks its ${end}: μ tan ${mm(deg)}° is ${mm(n2(mu * tanOf(deg)))}, 1 or more`;
  const into = Number.isFinite(sm.insertion)
    ? `${mm(n2(sm.insertion))} N to push in`
    : `no push clicks it in (${sp.lead >= 90 ? 'a square lead' : locks('lead', sp.lead)})`;
  if (!sm.holds) return `${into} and ${mm(n2(sm.removal))} N to pull out`;
  return (
    `${into} and ` +
    (sp.back >= 90
      ? 'it holds for good (a square back)'
      : `no force to pull it out is worked out (${locks('barb', sp.back)})`)
  );
};
const tanOf = (deg) => Math.tan((deg * Math.PI) / 180);
// The warning where that friction is past what a print has, as a model's findings: none at or under it
const frictionFindings = (mu) =>
  mu > FRICTION_MOST
    ? [
        finding(
          'warn',
          `friction μ ${mm(mu)} is past the ${FRICTION_MOST} printed plastic reaches on itself (0.2 to 0.6): the ` +
            `forces to push the pin in and pull it out are worked out at it, so they may read high. Measure it on ` +
            `the print, or give ${FRICTION_MOST} at most`,
          'pin.friction',
          { values: { friction: mu, most: FRICTION_MOST } },
        ),
      ]
    : [];
// A snap pin's sizes are an object of numbers: anything else (null, a name) is refused by name, not read into a
// TypeError
const sized = (what, p, example) => {
  if (p === null || typeof p !== 'object' || Array.isArray(p))
    refuse('fixings.input', `${what}: give the sizes as an object, ${example}, not ${shown(p)}`, {
      field: 'sizes',
      got: p,
    });
  return p;
};
// snapPin's sizes, checked as snapPinModel checks them before it draws
const pinSizes = (what, p) => {
  sized(what, p, '{ diameter: 3, length: 6 }');
  const { diameter, length, lip = 0.4, slot } = p;
  above(what, 'diameter', diameter);
  above(what, 'lip', lip);
  if (length !== undefined) above(what, 'length', length);
  if (slot !== undefined) above(what, 'slot', slot);
  return p;
};
const above = (what, k, v, unit = 'mm') => {
  if (!(isNum(v) && v > 0))
    refuse('fixings.input', `${what}: ${k} is a number above 0${unit ? `, in ${unit}` : ''} (got ${shown(v)})`, {
      field: k,
      got: v,
    });
  return v;
};
/**
 * A snap pin's forces: its two halves as snap hooks (snapHalf), together, each an arm from the slot's end (its root)
 * to the barb's widest point.
 * @param {{ diameter: number, length?: number, lip?: number, slot?: number, gap?: number, lead?: number,
 * back?: number }} p
 *   length: the shaft's, as snapPin takes it, which places the default slot (1 mm above the foot) and refuses a slot
 *   into the foot; give it or the slot
 * @param {{ E: number, friction?: number | null }} m E: the plastic's modulus, MPa; friction: μ between barb and
 * hole, 0 or more (default 0.3)
 * @returns {{ stiffness: number, strain: (travel: number) => number, travel: (strain: number) => number,
 * stress: (travel: number) => number,
 *   force: number, insertion: number, removal: number, holds: boolean, undercut: (strain: number) => number,
 *   slot: number, arm: number }}
 *   force: to close the halves by the lip, N; insertion and removal: along the pin, N (removal Infinity where the
 *   barb's back is square: it holds; each Infinity too where friction locks its face, μ tan of its
 *   angle 1 or more); undercut: the most the halves may close at a strain; slot: the slot's length,
 *   as given or by default; arm: each half's, from the slot's end to the barb's widest point (the slot less the
 *   barb's lead)
 */
export function snapPinModel(p, m) {
  const what = 'snapPinModel';
  sized(what, p, '{ diameter: 3, length: 6 }');
  const { diameter: d, length, lip = 0.4, slot, gap = 1, lead = 45, back = 45 } = p;
  if (!(m && m.E > 0))
    refuse('fixings.input', `${what}: the material needs a modulus E above 0 MPa (got ${m?.E})`, { field: 'input' });
  above(what, 'diameter', d);
  above(what, 'lip', lip);
  if (length !== undefined) above(what, 'length', length);
  if (slot !== undefined) above(what, 'slot', slot);
  if (!(isNum(gap) && gap >= 0 && gap < d))
    refuse(
      'fixings.input',
      `${what}: gap is the split's width, 0 mm or more and narrower than the ${mm(d)} mm peg (got ${shown(gap)})`,
      { field: 'gap', got: gap },
    );
  const shape = snapShape(what, { diameter: d, length, lip, slot, lead, back });
  const half = snapHalf(
    { length: shape.arm, thickness: (d - gap) / 2, width: 0.8 * d, undercut: lip, lead, back },
    m.E,
    frictionOf(what, m.friction),
  );
  return {
    ...half,
    slot: shape.slot,
    arm: shape.arm,
    stiffness: 2 * half.stiffness,
    force: 2 * half.force,
    insertion: 2 * half.insertion,
    removal: 2 * half.removal,
  };
}

// The strain a snap pin's halves may take in its plastic: in pla what printed pins have taken, as a strain, so it does
// not move with the maker's data sheet; in any other plastic, where none was tried, a multiple of its yield strain. A
// pla somebody measured to be weaker than the pins that were tried is held to that multiple too
/** @param {any} m the pin's material, as materialOf reads it */
function pinTakes(m) {
  const tried = DEFAULTS.snap_pin_pla.value / 100,
    yields = (DEFAULTS.snap_pin_brief.value * m.strength.value) / m.modulus.value;
  if (m.name === 'pla' && !(m.strength.kind === 'measured' && yields < tried))
    return {
      rule: 'snap_pin_pla',
      e: tried,
      why: `(fixings.snap_pin_pla, as the kit's printed pins have taken)`,
    };
  return {
    rule: 'snap_pin_brief',
    e: yields,
    why:
      `(fixings.snap_pin_brief, ${mm(DEFAULTS.snap_pin_brief.value)} times its yield strain, ${m.strength.name} ` +
      `${mm(m.strength.value)} MPa over ${m.modulus.name} ${mm(m.modulus.value)} MPa, as the kit's pins have taken ` +
      'in PLA)',
  };
}
// A snap pin's halves held to the strain the kit's printed pins have taken (fixings.snap_pin_brief, a share of the
// pin's plastic's yield strain; the 70% an annular snap is held to is under what printed pins have been seen to
// take). Each half is an arm from the slot's end to the barb's widest point, and its root strain 3 t y / 2L² is near
// enough in proportion to the barb y and falls with the arm L squared. Over the limit e, the longest barb that passes
// (a smaller barb also shortens the arm a little, so it is found by halving, rounded down to the hundredth) and the
// shortest slot that keeps the barb (the arm √(3 t y / 2e) plus the barb's lead, rounded up to the tenth) are named,
// where that slot still ends above the foot. A barb no wider than the socket's clearance never catches, so where the
// longest barb that passes is that small, only a longer slot (or a tougher plastic) will do.
function snapStrain(n, sp, sm, strain, m, clearance, given) {
  const { e, why } = pinTakes(m),
    t = (sp.diameter - sp.gap) / 2,
    ok = strain <= e * (1 + 1e-9),
    pc = (x) => `${mm(n2(x * 100))}%`,
    shape = (lip) => snapShape('pinModel', { ...sp, lip, slot: undefined }),
    // the arm a smaller barb would leave: on the default slot, or on the slot given, which a smaller barb (so a
    // shorter pin) would bring nearer the foot, taken at most to the foot's top so that the search never stops on it
    bends = (lip) => {
      const s = shape(lip),
        arm = (given ? Math.min(sp.slot, s.top - FOOT) : s.slot) - s.rise;
      return arm > 0 ? (3 * t * lip) / (2 * arm ** 2) : Infinity;
    };
  let lo = 0,
    hi = sp.lip;
  for (let i = 0; i < (ok ? 0 : 40); i++) {
    const mid = (lo + hi) / 2;
    if (bends(mid) <= e) lo = mid;
    else hi = mid;
  }
  const barb = Math.floor((ok ? sm.undercut(e) : lo) * 100 + 1e-9) / 100,
    here = snapShape('pinModel', sp),
    slot = Math.ceil((Math.sqrt((3 * t * sp.lip) / (2 * e)) + here.rise) * 10 - 1e-9) / 10,
    longest = here.top - FOOT,
    fits = slot <= longest + 1e-9,
    root = here.root < 1e-9 ? "at the foot's top" : `${mm(n2(here.root))} mm above the foot`;
  const says =
    `${pinName(n)}'s halves bend ${pc(strain)} at their roots as the ${mm(sp.lip)} mm barb closes them, each half ` +
    `an arm ${mm(n2(sm.arm))} mm from where the halves are joined, ${root}, to the barb's widest point, where ` +
    `${m.name} may take ${pc(e)} ${why}`;
  return finding(
    ok ? 'pass' : 'fail',
    ok
      ? `${says}: within`
      : `${says}: over it, so the pin breaks as it goes in. ` +
          (barb > clearance
            ? `A barb of ${mm(barb)} mm at most passes on this slot ('${pinName({ ...n, barb })}'` +
              (given && sp.slot > shape(barb).top - FOOT + 1e-9
                ? `, with the slot down to the foot's top, slot: ${mm(n2(shape(barb).top - FOOT))}`
                : '') +
              '). '
            : `Only a barb of ${mm(barb)} mm passes on this slot, no wider than the socket's ${mm(clearance)} mm ` +
              `clearance each side, so it would not catch. `) +
          (fits
            ? `A slot of ${mm(slot)} mm or longer (slot: ${mm(slot)}) keeps the ${mm(sp.lip)} mm barb, and a ` +
              `tougher plastic takes more`
            : `No slot keeps the ${mm(sp.lip)} mm barb on this shaft: one down to the foot's top ` +
              `(slot: ${mm(n2(longest))}) is still too short. A tougher plastic takes more`),
    'pin.strain',
    {
      values: { strain: n4(strain), permissible: n4(e), arm: n2(sm.arm), barb, slot: fits ? slot : null },
      refs: { pin: pinName(n), material: m.name },
    },
  );
}

// ---------- pins by name ----------
/** The kinds of pin there are: a printed snap pin, a bought steel dowel, a cut length of filament, a printed plain
 * pin. */
export const PIN_KINDS = ['snap', 'dowel', 'filament', 'printed'];
/** The fits a plain pin takes in its hole: press (it grips) and slip (it turns, a hinge pin). */
export const PIN_FITS = ['press', 'slip'];
/**
 * The grammar a pin's name is read by. parsePin reads it and nothing else does.
 * @type {string}
 */
export const PIN_GRAMMAR = [
  'pin      = kind diameter "x" length { word }        snap pin 4x6, dowel 3x12, filament pin 1.75x12, ' +
    'printed pin 4x10',
  'kind     = "snap pin" | "dowel" | "filament pin" | "printed pin"      ("pins" and "dowel pin" are read too)',
  "diameter = number                                    mm: the peg's, below a snap pin's barb",
  'length   = number [ "mm" ]                           mm: a snap pin\'s shaft from its foot to its barb; a ' +
    "plain pin's whole length",
  'word     = "barb" number                             a snap pin\'s barb past its peg (default 0.4)',
  '         | "ISO 8734" | "ISO 2338"                   a dowel\'s standard: hardened and ground (the ' +
    'default), or unhardened',
].join('\n');
const KIND_WORDS = [
  [/^snap\s*pins?$/i, 'snap'],
  [/^dowel(?:\s*pins?)?s?$/i, 'dowel'],
  [/^filament(?:\s*pins?)?$/i, 'filament'],
  [/^printed\s*pins?$/i, 'printed'],
];
const STANDARDS = { 'iso 8734': 'ISO 8734', 'iso 2338': 'ISO 2338' };

/**
 * A pin's name read by the grammar.
 * @param {string} name 'snap pin 4x6', 'snap pin 2.5x4 barb 0.3', 'dowel 3x12', 'dowel 3x12 ISO 2338', 'filament pin
 * 1.75x12', 'printed pin 4x10'
 * @returns {{ kind: 'snap' | 'dowel' | 'filament' | 'printed', diameter: number, length: number, barb: number | null,
 * standard: string | null }}
 */
export function parsePin(name) {
  const what = 'pin name',
    help =
      "A pin is its kind, then diameter x length in mm: 'snap pin 4x6', 'dowel 3x12', 'filament pin " +
      "1.75x12', 'printed pin 4x10'";
  if (typeof name !== 'string' || !name.trim())
    refuse('fixings.input', `${what}: give a name, not ${shown(name)}. ${help}`, { field: 'name', got: name });
  const t = /^\s*([a-z][a-z\s]*?)\s+(\d*\.?\d+)\s*[x×*]\s*(\d*\.?\d+)\s*(?:mm\b)?(.*)$/i.exec(name);
  const kind = t && KIND_WORDS.find(([re]) => re.test(t[1].trim()))?.[1];
  if (!t || !kind) refuse('fixings.name', `${what}: "${name}" is no pin. ${help}`, { field: 'name' });
  const diameter = Number(t[2]),
    length = Number(t[3]);
  if (!(diameter > 0 && length > 0))
    refuse('fixings.name', `${what}: "${name}": a pin's diameter and length are above 0 mm`, { field: 'sizes' });
  let rest_ = t[4].trim().toLowerCase(),
    barb = null,
    standard = null;
  const b = /\bbarb\s+(\d*\.?\d+)\s*(?:mm\b)?/.exec(rest_);
  if (b) {
    if (kind !== 'snap') refuse('fixings.name', `${what}: "${name}": only a snap pin has a barb`, { field: 'sizes' });
    barb = Number(b[1]);
    if (!(barb > 0)) refuse('fixings.name', `${what}: "${name}": a barb is above 0 mm`, { field: 'sizes' });
    rest_ = rest_.replace(b[0], ' ');
  }
  const s = /\biso\s*(8734|2338)\b/.exec(rest_);
  if (s) {
    if (kind !== 'dowel')
      refuse('fixings.name', `${what}: "${name}": only a dowel is bought to a standard`, { field: 'sizes' });
    standard = STANDARDS[`iso ${s[1]}`];
    rest_ = rest_.replace(s[0], ' ');
  }
  const left = rest_.split(/[\s,]+/).filter((w) => w && w !== 'pin' && w !== 'pins');
  if (left.length)
    refuse(
      'fixings.name',
      `${what}: "${name}": nothing is called "${left.join(' ')}". After the size come only "barb 0.4" (a ` +
        `snap pin) or "ISO 8734" / "ISO 2338" (a dowel)`,
      { field: 'name' },
    );
  return { kind, diameter, length, barb, standard: kind === 'dowel' ? (standard ?? 'ISO 8734') : null };
}
/** Whether a text is a pin's name, by the grammar. @param {unknown} name @returns {boolean} */
export const isPinName = (name) => {
  try {
    parsePin(/** @type {string} */ (name));
    return true;
  } catch (failed) {
    rethrowUnloaded(failed);
    return false;
  }
};
/** A pin's name in its one spelling. */
const pinName = (p) =>
  (p.kind === 'snap' ? 'snap pin' : p.kind === 'dowel' ? 'dowel' : `${p.kind} pin`) +
  ` ${mm(p.diameter)}x${mm(p.length)}` +
  (p.barb != null && p.barb !== 0.4 ? ` barb ${mm(p.barb)}` : '') +
  (p.standard && p.standard !== 'ISO 8734' ? ` ${p.standard}` : '');
const pinRest = (k) => rest(`pins.${k}`, PINS[k]);
const nearest = (list, x) => {
  const below = list.filter((v) => v < x).at(-1),
    over = list.find((v) => v > x);
  return [below, over].filter((v) => v != null);
};

/**
 * @typedef {{ kind: 'pin', type: 'snap' | 'dowel' | 'filament' | 'printed', name: string, said: string,
 * diameter: number, length: number,
 *   made: 'bought' | 'cut' | 'printed', standard: string | null, fit: 'snap' | 'press' | 'slip', material: string,
 *   pinMaterial: string, hole:
 *   { diameter: number, nominal: number, comp: number, clearance: number, into: string, axis: 'x' | 'y' | 'z',
 *   teardrop: boolean, rules: string[] }, snap: { lip: number, slot: number, arm: number, gap: number, lead: number,
 *   back: number, head: number, insertion: number, removal: number, force: number, strain: number, holds: boolean } |
 *   null, grams: number, shear: number, bearing: number, pull: number | null, load: number | null, margin: number |
 *   null, governs: string | null, thickness: number | null, rests: object[], findings: object[] }} Pin
 *   diameter, length: the pin's (a snap pin's length is its shaft, foot to barb); made: bought (a dowel), cut
 *   (filament) or printed; fit: how it sits in its hole; material: the part's plastic, which the pin bears on;
 *   pinMaterial: the pin's own; hole: what to draw for it (diameter as drawn; nominal: the pin's; comp: hole
 *   compensation added; clearance: added across past that, less than 0 for a press); snap: a snap pin's figures and
 *   forces (insertion and removal along the pin, N; force: to close the halves; strain: at the halves' roots, closed
 *   by the barb; slot: from the tip, by default to 1 mm above the foot; arm: each half's, from the slot's end to the
 *   barb's widest point, what the strain is worked out on); shear: what the pin carries across its shear planes, N;
 *   bearing: what the printed hole takes before it crushes, N; pull: what a snap pin holds along its axis, N; load
 *   and margin: the load given (across the pin, N) and the least of shear, bearing and pull over it
 */

/**
 * A pin as a model by name: its hole's fit from the printer's rules, its mass, what it carries, and for a snap pin the
 * force to push it in and pull it out. Refused by name where it does not fit its part: a plain pin longer than the
 * thickness it goes in stands proud; a snap pin's shaft shorter than the thickness never lets its barb out, and one
 * more than fixings.snap_play longer rattles.
 * @param {string | Pin} p a pin's name (see PIN_GRAMMAR) or its model
 * @param {{ fit?: 'press' | 'slip', printer?: object, material?: string | object, pinMaterial?: string | object,
 * load?: number, pull?: number,
 *   thickness?: number, grip?: number, planes?: number, axis?: 'x' | 'y' | 'z', into?: string, anyLength?: boolean,
 *   sets?: object, slot?: number, gap?: number, lead?: number, back?: number, head?: number,
 *   friction?: number | null }} [o]
 *   fit: a plain pin's, press (the default) or slip; printer: the printer's rule set or values (default the X1C);
 *   material: the part's plastic (default PLA); pinMaterial: a printed or filament pin's (default the part's);
 *   load: across the pin, N, which its shear and the hole's bearing are held to with fixings.load_margin; pull: along a
 *   snap pin, N; thickness: what the pin goes through or into, along it, mm; grip: the shortest length of pin in one
 *   part, which bears the load (default half the thickness, or of the length); planes: shear planes (default 1, two
 *   parts); axis or into: the hole's way (a hole lying on its side is a teardrop); anyLength: a dowel length the sold
 *   list does not have; slot, gap, lead, back, head, friction: a snap pin's, as snapPin and snapPinModel take them
 *   (a pull is not judged where friction alone holds the barb)
 * @returns {Pin}
 */
export function pinModel(p, o = {}) {
  const what = 'pinModel';
  optionsOf(what, o, "{ fit: 'press', load: 20 }");
  if (p && typeof p === 'object' && p.kind === 'pin') return p;
  const n = parsePin(p),
    pr = printerOf(what, o.printer),
    dir = directionOf(what, o, '-z'),
    out = [],
    rests = [];
  const mat = materialOf(what, o.material ?? 'pla', o.sets),
    pinMat = n.kind === 'dowel' ? null : materialOf(what, o.pinMaterial ?? o.material ?? 'pla', o.sets);
  const { f: weak } = weakest(mat),
    d = n.diameter,
    L = n.length;
  // The pin itself: a dowel held to what is sold, filament to its own diameter, a printed pin to what prints
  if (n.kind === 'dowel') {
    const ds = PINS.dowel_diameters.value,
      ls = PINS.dowel_lengths.value;
    if (!ds.includes(d))
      refuse(
        'fixings.name',
        `${what}: no ${n.standard} dowel is ${mm(d)} mm across: the nearest ` +
          `${nearest(ds, d).length > 1 ? 'are' : 'is'} ${nearest(ds, d).map(mm).join(' and ')} mm ` +
          `(pins.dowel_diameters: ${ds.map(mm).join(', ')})`,
        { field: 'sizes' },
      );
    if (!ls.includes(L) && !o.anyLength)
      refuse(
        'fixings.name',
        `${what}: a dowel is not sold ${mm(L)} mm long: the nearest ` +
          `${nearest(ls, L).length > 1 ? 'are' : 'is'} ${nearest(ls, L).map(mm).join(' and ')} mm ` +
          `(pins.dowel_lengths). For a length you know you can buy, pass { anyLength: true }`,
        { field: 'name' },
      );
    rests.push(pinRest('dowel_diameters'), pinRest('dowel_lengths'), pinRest('dowel_tolerance'));
  } else if (n.kind === 'filament') {
    if (d !== PINS.filament_diameter.value)
      refuse(
        'fixings.fit',
        `${what}: a filament pin is the printer's filament, ${mm(PINS.filament_diameter.value)} mm across ` +
          `(pins.filament_diameter), not ${mm(d)} mm: for a thicker peg, name a printed pin or a dowel`,
        { field: 'sizes' },
      );
    rests.push(pinRest('filament_diameter'), pinRest('filament_tolerance'));
  } else if (d < DEFAULTS.pin_least.value)
    refuse(
      'fixings.fit',
      `${what}: a ${n.kind === 'snap' ? 'snap' : 'printed'} pin ${mm(d)} mm across is under ` +
        `fixings.pin_least, ${mm(DEFAULTS.pin_least.value)} mm: thinner, it is a few lines of plastic and ` +
        `breaks as it goes in. Use filament or a dowel`,
      { field: 'sizes' },
    );
  if (n.kind === 'snap' && o.fit != null)
    refuse(
      'fixings.input',
      `${what}: a snap pin's fit is its socket's (x1c.snap_clearance): give fit only for a plain pin`,
      { field: 'sizes' },
    );
  const fit = n.kind === 'snap' ? 'snap' : oneOf(what, 'fit', o.fit ?? 'press', PIN_FITS);

  // The hole: a snap pin's socket is drawn as it is (the peg plus snap_clearance each side); a plain pin's is the pin,
  // plus the hole compensation a printed hole needs, less pin_press or plus pin_slip
  let hole;
  if (n.kind === 'snap') {
    const c = pr.n('snap_clearance');
    rests.push(pr.rest('snap_clearance'));
    hole = { diameter: r3(d + 2 * c), nominal: d, comp: 0, clearance: r3(2 * c), rules: [pr.cite('snap_clearance')] };
    out.push(
      finding(
        'info',
        `${pinName(n)}'s socket drawn ${mm(hole.diameter)} mm: the ${mm(d)} mm peg plus ` +
          `${pr.cite('snap_clearance')} ${mm(c)} mm each side (` +
          (pr.rest('snap_clearance').kind === 'estimate'
            ? 'an estimate until the holds coupon measures it'
            : `${pr.rest('snap_clearance').kind}`) +
          `), as drawn, so the split halves close to let the barb through`,
        'pin.hole',
        {
          values: { diameter: hole.diameter, nominal: d, clearance: hole.clearance },
          refs: { pin: pinName(n), rule: pr.cite('snap_clearance') },
        },
      ),
    );
  } else {
    const comp = pr.n('hole_comp'),
      k = fit === 'press' ? 'pin_press' : 'pin_slip',
      c = pr.n(k),
      clearance = fit === 'press' ? -c : c;
    rests.push(pr.rest('hole_comp'), pr.rest(k));
    out.push(...pr.odd('hole_comp'));
    hole = {
      diameter: r3(d + comp + clearance),
      nominal: d,
      comp,
      clearance: r3(clearance),
      rules: [pr.cite('hole_comp'), pr.cite(k)],
    };
    out.push(
      finding(
        'info',
        `${pinName(n)}'s ${fit} hole drawn ${mm(hole.diameter)} mm: the ${mm(d)} mm pin, plus ` +
          `${pr.cite('hole_comp')} ${mm(comp)} mm across since a printed hole comes out small, ` +
          `${fit === 'press' ? 'less' : 'plus'} ${pr.cite(k)} ${mm(c)} mm (` +
          `${pr.figure(k)?.kind ?? pr.rest(k).kind}) so it ${fit === 'press' ? 'grips' : 'turns'}`,
        'pin.hole',
        {
          values: { diameter: hole.diameter, nominal: d, comp, clearance: hole.clearance },
          refs: { pin: pinName(n), fit, rule: pr.cite(k) },
        },
      ),
    );
    if (n.kind === 'filament')
      out.push(
        finding(
          'info',
          `filament is ${mm(d)} ± ${mm(PINS.filament_tolerance.value)} mm (pins.filament_tolerance, ` +
            `community): measure the reel the pin is cut from, as a ${fit} fit is closer than that`,
          'pin.tolerance',
          { values: { tolerance: PINS.filament_tolerance.value } },
        ),
      );
    if (n.kind === 'printed')
      out.push(
        finding(
          'info',
          `a printed pin is itself printed, standing, so its size is as close as the printer's: try the ` +
            `${fit} fit before relying on it`,
          'pin.printed',
        ),
      );
  }
  hole.into = dir.into;
  hole.axis = dir.axis;
  hole.teardrop = dir.across;
  out.push(
    finding(
      'pass',
      dir.across
        ? `${said(dir.into)}, the hole is a teardrop: a 45° roof, so it prints with no support`
        : `${said(dir.into)}, a round hole prints as drawn`,
      'pin.printable',
      { values: { into: dir.into } },
    ),
  );

  // A snap pin's barb and its forces
  let snap = null,
    solid = null;
  if (n.kind === 'snap') {
    const lip = n.barb ?? 0.4,
      sp = {
        diameter: d,
        length: L,
        lip,
        slot: o.slot,
        gap: o.gap ?? 1,
        lead: o.lead ?? 45,
        back: o.back ?? 45,
        head: o.head ?? d / 2,
      };
    snapShape(what, sp); // refuses a slot into the foot or inside the barb, by pinModel's name
    const mu = frictionOf(what, o.friction),
      sm = snapPinModel(sp, { E: pinMat.modulus.value, friction: mu }),
      strain = sm.strain(lip);
    sp.slot = sm.slot;
    snap = {
      ...sp,
      slot: n4(sm.slot),
      arm: n4(sm.arm),
      insertion: n2(sm.insertion),
      removal: Number.isFinite(sm.removal) ? n2(sm.removal) : Infinity,
      force: n2(sm.force),
      strain: +strain.toFixed(4),
      holds: sm.holds,
    };
    rests.push(rest(pinMat.modulus.name, pinMat.modulus));
    out.push(
      finding(
        'info',
        `${pinName(n)}: ${snapForces(sm, sp, mu)}, its halves ` +
          `bending ${mm(n2(strain * 100))}% at their roots as the ${mm(lip)} mm barb closes them ` +
          `(two snap hooks, 3ty / 2L², each an arm L of ${mm(n2(sm.arm))} mm from the slot's end to the barb, on ` +
          `${pinMat.modulus.name} ${mm(pinMat.modulus.value)} MPa, μ ` +
          `${mm(mu)})`,
        'pin.snap',
        { values: { insertion: snap.insertion, removal: snap.removal, strain: snap.strain } },
      ),
    );
    out.push(...frictionFindings(mu));
    out.push(snapStrain(n, sp, sm, strain, pinMat, pr.n('snap_clearance'), o.slot != null));
    rests.push(
      rest(pinMat.strength.name, pinMat.strength),
      rest(pinMat.modulus.name, pinMat.modulus),
      rest(`fixings.${pinTakes(pinMat).rule}`, DEFAULTS[pinTakes(pinMat).rule]),
    );
    solid = snapPin(sp);
  }

  // Mass: a solid's volume by its density
  const area = (Math.PI * d * d) / 4,
    density = n.kind === 'dowel' ? { ...DEFAULTS.steel_density, name: 'fixings.steel_density' } : pinMat.density;
  if (!density)
    refuse('fixings.rule', `${what}: ${pinMat.name} has no density in its rule set, so the pin cannot be weighed`, {
      field: 'rules',
    });
  const volume = solid ? jscad.measurements.measureVolume(solid) : area * L,
    grams = +((volume * density.value) / 1000).toFixed(3);
  rests.push(rest(density.name, density));

  // What it fits: a plain pin no longer than the part; a snap pin's shaft as long as the part, and a little more
  let thickness = null;
  if (o.thickness != null) {
    thickness = positive(what, 'thickness', o.thickness);
    if (n.kind === 'snap') {
      const play = DEFAULTS.snap_play.value;
      if (L < thickness - 1e-9)
        refuse(
          'fixings.fit',
          `${what}: ${pinName(n)}'s shaft is ${mm(L)} mm long, and the parts it goes through are ` +
            `${mm(thickness)} mm thick: it is too short for its part, and the barb never clicks out past the ` +
            `far face. Use a shaft of ${mm(thickness)} mm to ${mm(thickness + play)} mm`,
          { field: 'sizes' },
        );
      if (L > thickness + play + 1e-9)
        refuse(
          'fixings.fit',
          `${what}: ${pinName(n)}'s shaft is ${mm(L)} mm long, and the parts it goes through are ` +
            `${mm(thickness)} mm thick: it is too long for its part, so the barb clicks out ` +
            `${mm(r3(L - thickness))} mm past the far face and the pin rattles (fixings.snap_play allows ` +
            `${mm(play)} mm). Use a shaft of ${mm(thickness)} mm to ${mm(thickness + play)} mm`,
          { field: 'sizes' },
        );
      rests.push(rest('fixings.snap_play', DEFAULTS.snap_play));
      out.push(
        finding(
          'pass',
          `${pinName(n)}'s ${mm(L)} mm shaft through ${mm(thickness)} mm of parts: the barb clicks out ` +
            `${mm(r3(L - thickness))} mm past the far face (fixings.snap_play allows ${mm(play)} mm)`,
          'pin.length',
          { values: { length: L, thickness } },
        ),
      );
    } else {
      if (L > thickness + 1e-9) {
        const fits = n.kind === 'dowel' ? PINS.dowel_lengths.value.filter((x) => x <= thickness).at(-1) : null;
        refuse(
          'fixings.fit',
          `${what}: ${pinName(n)} is ${mm(L)} mm long, and the parts it goes in hold ${mm(thickness)} mm of ` +
            `it: it is too long for its part, and stands ${mm(r3(L - thickness))} mm proud. ` +
            (fits != null
              ? `The longest dowel that fits is ${mm(fits)} mm (pins.dowel_lengths)`
              : `Cut it to ${mm(thickness)} mm`) +
            `, or make the parts thicker`,
          { field: 'sizes' },
        );
      }
      out.push(
        finding(
          'pass',
          `${pinName(n)}, ${mm(L)} mm long, in ${mm(thickness)} mm of parts: it stands proud of nothing`,
          'pin.length',
          { values: { length: L, thickness } },
        ),
      );
    }
  }

  // Strength: the pin's shear across its planes, and the printed hole's bearing on its grip; a snap pin also its pull
  const planes = o.planes ?? 1;
  if (!(Number.isInteger(planes) && planes >= 1))
    refuse(
      'fixings.input',
      `${what}: planes is how many shear planes the pin crosses, a whole number from 1 (two parts; got ` +
        `${shown(o.planes)})`,
      { field: 'planes' },
    );
  const grip = o.grip != null ? positive(what, 'grip', o.grip) : (thickness ?? L) / 2,
    ratio = DEFAULTS.shear_ratio.value;
  let tau, tauSays;
  if (n.kind === 'dowel') {
    tau = PINS.dowel_shear.value;
    tauSays = `pins.dowel_shear ${mm(tau)} MPa, an estimate that understates a hardened pin`;
    rests.push(pinRest('dowel_shear'));
  } else {
    // (filament: the strand's own strength; a printed pin stands, so its shear plane is a layer's)
    const along_ = n.kind === 'filament' ? pinMat.strength : weakest(pinMat).f;
    tau = along_.value * ratio;
    tauSays = `${along_.name} ${mm(along_.value)} MPa × fixings.shear_ratio ${mm(+ratio.toFixed(3))}, an estimate`;
    rests.push(rest(along_.name, along_), rest('fixings.shear_ratio', DEFAULTS.shear_ratio));
  }
  const shearArea = n.kind === 'snap' ? area - (o.gap ?? 1) * d : area,
    shear = n1(tau * shearArea * planes),
    bearing = n1(weak.value * d * grip);
  rests.push(rest(weak.name, weak));
  // (a barb that friction alone holds: the sum has no answer, and a pull may not rest on it)
  const locked = snap != null && snap.holds && snap.back < 90;
  let pull = null;
  if (snap && !locked) {
    const tensile = n1(weakest(pinMat).f.value * shearArea);
    pull = Number.isFinite(snap.removal) ? Math.min(snap.removal, tensile) : tensile;
  }
  const caps = { shear, bearing, ...(pull != null ? { pull } : {}) };
  const load = o.load != null ? positive(what, 'load (across the pin, in N)', o.load) : null,
    pullLoad = o.pull != null ? positive(what, 'pull (along the pin, in N)', o.pull) : null;
  if (pullLoad != null && !snap)
    refuse(
      'fixings.input',
      `${what}: pull is along a snap pin: a plain pin holds by its press fit, which these sums do not give, ` +
        `so hold it along by a shoulder or glue`,
      { field: 'pull' },
    );
  const margins = {
    ...(load != null ? { shear: n2(shear / load), bearing: n2(bearing / load) } : {}),
    ...(pullLoad != null && pull != null ? { pull: n2(pull / pullLoad) } : {}),
  };
  const governs = Object.keys(margins).length ? Object.entries(margins).sort((x, y) => x[1] - y[1])[0][0] : null,
    margin = governs ? margins[governs] : null;
  const want = DEFAULTS.load_margin.value,
    says =
      `${pinName(n)} carries ${mm(shear)} N in shear (${planes} plane${planes > 1 ? 's' : ''}, ${tauSays}); ` +
      `the printed hole takes ${mm(bearing)} N in bearing on ${mm(grip)} mm of grip (${weak.name} ` +
      `${mm(weak.value)} MPa, taken as what it bears: an estimate)` +
      (pull != null ? `; it holds ${mm(pull)} N along` : ''),
    unjudged = locked && pullLoad != null;
  if (margin == null && !unjudged)
    out.push(finding('info', `${says}: give load to have it checked`, 'pin.strength', { values: caps }));
  else out.push(strengthFinding(says, { caps, load, pull: pullLoad, margin, governs, want, unjudged }));
  rests.push(rest('fixings.load_margin', DEFAULTS.load_margin));
  out.push(finding('info', `${pinName(n)} weighs ${mm(grams)} g`, 'pin.mass', { values: { grams } }));
  return {
    kind: 'pin',
    type: n.kind,
    name: pinName(n),
    said: String(p),
    diameter: d,
    length: L,
    made: n.kind === 'dowel' ? 'bought' : n.kind === 'filament' ? 'cut' : 'printed',
    standard: n.standard,
    fit,
    material: mat.name,
    pinMaterial: pinMat ? pinMat.name : 'steel',
    hole,
    snap,
    grams,
    shear,
    bearing,
    pull,
    load,
    margin,
    governs,
    thickness,
    rests,
    findings: out,
  };
}
// What a pin carries against the loads given: the least margin's verdict, and a warning at best where a pull along it
// is not judged, as friction alone holds the barb
function strengthFinding(says, { caps, load, pull, margin, governs, want, unjudged }) {
  const level = margin == null || margin >= want ? 'pass' : margin >= 1 ? 'warn' : 'fail',
    loads = [
      ...(load != null ? [`${mm(load)} N across`] : []),
      ...(pull != null && !unjudged ? [`${mm(pull)} N along`] : []),
    ];
  const judged =
      margin == null
        ? []
        : [
            `${loads.join(' and ')} leaves ${mm(margin)} times over in ${governs}` +
              {
                pass: '',
                warn: `, under the ${mm(want)} times fixings.load_margin asks`,
                fail: ': it gives way',
              }[level],
          ],
    not = unjudged
      ? [
          `the ${mm(pull)} N along is not judged, as friction alone holds the barb: give a friction measured on the ` +
            `print, or a square back (back: 90)`,
        ]
      : [];
  return finding(
    unjudged && level === 'pass' ? 'warn' : level,
    `${says}: ${[...judged, ...not].join('; ')}`,
    'pin.strength',
    { values: { ...caps, load, pull, margin, governs } },
  );
}
/**
 * The hole for a pin, to subtract: round standing up, a teardrop lying on its side, the diameter pinModel gives it.
 * @param {string | Pin} p @param {object} [o] as pinModel, and at: the point on the face where the hole starts; depth:
 *   how deep (default the thickness, else the pin's length); through: out of the far face (default true where depth is
 *   the thickness)
 * @returns {Solid & { model: ReturnType<typeof pinModel> }} a JSCAD geom3 with .model holding pinModel's numbers
 */
export function pinHole(p, o = {}) {
  const what = 'pinHole',
    m = pinModel(p, optionsOf(what, o, "{ fit: 'slip', depth: 6 }")),
    at = pointOf(what, o.at);
  const depth = o.depth != null ? positive(what, 'depth', o.depth) : (m.thickness ?? m.length),
    through = o.through ?? (o.depth == null && m.thickness != null);
  if (typeof through !== 'boolean')
    refuse('fixings.input', `${what}: through is true or false (got ${shown(o.through)})`, {
      field: 'through',
      got: o.through,
    });
  const h = m.hole,
    g = h.teardrop
      ? teardropHole({ d: h.diameter, length: depth, at, into: h.into, through })
      : along(bore([[h.diameter / 2, depth]], { through }), h.into, at);
  return Object.assign(g, { model: m });
}

/**
 * A pin's solid, standing on the bed at z = 0: a snap pin as snapPin draws it from its model's figures, a plain pin a
 * cylinder with its ends eased (a dowel's are rounded, a printed pin's chamfered against the first layer's spread).
 * @param {string | Pin} p @param {object} [o] as pinModel @param {{ union: Function, subtract: Function }} [ops] for a
 * snap pin
 * @returns {Solid & { model: Record<string, any> }} a JSCAD geom3 with .model
 */
export function pin(p, o = {}, ops) {
  const m = pinModel(p, o);
  if (m.snap) {
    const { lip, slot, gap, lead, back, head } = m.snap;
    return Object.assign(snapPin({ diameter: m.diameter, length: m.length, lip, slot, gap, lead, back, head }, ops), {
      model: m,
    });
  }
  const r = m.diameter / 2,
    c = Math.min(m.made === 'printed' ? printerOf('pin', o.printer).n('chamfer') : 0.2, r / 3, m.length / 4);
  return Object.assign(
    lathe(
      [
        [0, 0],
        [r - c, 0],
        [r, c],
        [r, m.length - c],
        [r - c, m.length],
        [0, m.length],
      ],
      m.made === 'printed' ? 48 : LIGHT * 2,
    ),
    { model: m },
  );
}
