// The kinds of gear the driven one of a pair may be, each in one entry: how it is modelled and drawn, how it sits and
// meshes against the driver, and where its tips and roots are. mesh(), printable(), contact() and diagram() read a gear
// through this table, so a kind with no entry is refused by name rather than taken for an outer gear, and a new kind is
// one entry here.
import { refuse } from '@rulecad/fea';
import { gearModel, internalModel, rackModel, spurProfile, internalProfile, rackProfile } from './core.mjs';
import { fmt, involute as inv } from './checks.mjs';

const DEG = Math.PI / 180;

/**
 * @typedef {object} GearKind
 * @property {string} says what it is called in a message
 * @property {string} mate what a pair's findings call it as the second gear: 'second gear', 'ring', 'rack'
 * @property {(p: object) => object} model its numbers (gearModel, internalModel or rackModel)
 * @property {(p: object) => number[][][]} loops its outline's loops as drawn
 * @property {(p: object) => number[][]} mating the loop its teeth are on
 * @property {boolean} rack whether it slides rather than turns
 * @property {number} side which side of the driver's axis its own centre is (1: across the pitch point, an outer gear;
 *   -1: behind the driver, a ring round it; 0: a rack, which has none)
 * @property {boolean} drives whether it can drive the others: an outer gear, one of which every pair has
 * @property {boolean} sameHand whether helical teeth on it are of the driver's hand (an outer gear's are the opposite)
 * @property {(g: object, centre: number[] | null, spare: number) => (p: number[]) => boolean} reaches whether a point
 *   lies where its teeth reach (inside its tip circle, outside a ring's, under a rack's tip line, with spare to spare)
 * @property {(g: object) => string} called the pair's title says it so
 * @property {(a: object, b: object) => { need: number, ratio: number, angle: number }} meets where it meshes with the
 *   outer gear a: the centre distance they need (mm; the pinion's centre above a rack's pitch line), the ratio, and the
 *   working pressure angle there (radians)
 * @property {(a: object, b: object, at: number) => { angle: number, path: number, crowded: boolean }} rolls how they
 *   roll with their axes at mm apart: the working pressure angle (radians), the length of the path of contact (mm), and
 *   whether they are too close to roll at all
 * @property {(a: object, b: object, at: number) => number[]} room the room under a's tips and under b's, at mm apart
 * @property {(a: object, b: object, at: number, angle: number) => { margin: number, play: number } | null} fouls how
 *   far a pinion's tips clear a ring's as they leave, and the backlash's share, radians of the ring's turn; null for a
 *   kind whose tips can't foul so, or where the tips don't cross
 * @property {(need: string) => string} apart what to do where the axes are too close for the tips
 * @property {(by: string, need: string) => string} tight the axes set tighter than they need, by mm
 * @property {(by: string, need: string) => string} loose the same, looser
 * @property {(a: object, b: object, ratio: number) => string} turns the ratio in words
 * @property {(g: object) => number[]} tipAt a point on its first tooth's tip, for a finding's place
 * @property {(g: object) => number[]} rootAt the same at its root
 * @property {(g: object) => number} spread how much further from the axis its teeth end than where the helix angle is
 *   measured, as a share: a helical tooth leans that much more there
 */

const d2 = ([x, y], [px, py]) => (x - px) ** 2 + (y - py) ** 2;

// The working pressure angle of shifted gears: inv αw = inv α + 2 tan α (x1 ± x2) / (z1 ± z2), solved by Newton
function working(a, sum, zs) {
  const want = inv(a) + (2 * Math.tan(a) * sum) / zs;
  let w = a;
  for (let i = 0; i < 30; i++) w -= (inv(w) - want) / Math.tan(w) ** 2;
  return w;
}
// Two gears' pressure angle as drawn, and where they mesh once shifted: shift and teeth, the sum of an outer pair's and
// the difference of a ring's and its pinion's
function meetsAt(a, shift, teeth) {
  const al = a.pressureAngle * DEG,
    angle = working(al, shift, teeth);
  return { angle, need: (teeth * a.module * Math.cos(al)) / (2 * Math.cos(angle)) };
}
// How far along the line of action a gear's tip circle is from where the line touches its base circle
const tipPath = (tip, base) => Math.sqrt(tip ** 2 - base ** 2);
const turned = (a, b, ratio) =>
  `${fmt(Math.abs(ratio), 4)} turns of the second for each turn of the first (${a.teeth}:${b.teeth}), ` +
  (ratio < 0 ? 'turning opposite ways' : 'the same way');

// A pinion in a ring: as a pinion tooth leaves the ring's space its tip swings out past the ring tooth's corner
// (trochoid interference). KHK's condition (Gear Technical Reference, internal gears), which honours shift and the
// centre: θ1 z1/z2 + inv αw − inv αa2 ≥ θ2, with θ1 = acos((ra2² − ra1² − a²) / 2a ra1) + inv αa1 − inv αw and
// θ2 = acos((a² + ra2² − ra1²) / 2a ra2), in radians of the ring's turn. It replaces the rule of thumb that a ring
// needs 10 teeth more than its pinion, which failed rings that clear (20 in 28) and passed shifted ones that don't.
// KHK's other condition, involute interference, assumes a cutter's root under the pinion's base circle; the kit's
// flanks run straight in there, and contact() tests the outlines as drawn.
function ringFouls(a, b, at, angle) {
  const ra1 = a.tip / 2,
    ra2 = b.tip / 2,
    z = a.teeth / b.teeth;
  const k1 = (ra2 ** 2 - ra1 ** 2 - at ** 2) / (2 * at * ra1),
    k2 = (at ** 2 + ra2 ** 2 - ra1 ** 2) / (2 * at * ra2);
  if (!(Math.abs(k1) <= 1 && Math.abs(k2) <= 1)) return null;
  const aa1 = Math.acos(a.base / 2 / ra1),
    aa2 = Math.acos(b.base / 2 / Math.max(ra2, b.base / 2));
  const t1 = Math.acos(k1) + inv(aa1) - inv(angle),
    t2 = Math.acos(k2);
  return {
    margin: t1 * z + inv(angle) - inv(aa2) - t2,
    // each tooth's share of the backlash on one flank (a quarter of each gear's), as the same angle of the ring
    play: (a.backlash / 4 / (a.pitch / 2)) * z + b.backlash / 4 / (b.pitch / 2),
  };
}

/**
 * Each kind of driven gear, once: how it is modelled and drawn, how it meshes with an outer gear and what is said of the
 * pair, and where its tips and roots are for how it prints. GearKind says what each entry holds. contact() and diagram()
 * read it (through gearKind), mesh() (mesh.mjs) and printable() (printing.mjs).
 * @type {Readonly<Record<string, GearKind>>}
 */
export const GEAR_KINDS = Object.freeze({
  external: {
    says: 'an outer gear',
    mate: 'second gear',
    model: gearModel,
    loops: (p) => spurProfile(p).loops,
    mating: (p) => spurProfile(p).loops[0],
    rack: false,
    side: 1,
    drives: true,
    sameHand: false,
    reaches: (g, O, spare) => (p) => d2(p, O) < (g.tip / 2 + spare) ** 2,
    called: (g) => `${g.teeth}`,
    meets: (a, b) => ({ ...meetsAt(a, a.shift + b.shift, a.teeth + b.teeth), ratio: -a.teeth / b.teeth }),
    rolls: (a, b, at) => {
      const bases = a.base / 2 + b.base / 2,
        angle = Math.acos(Math.min(1, bases / at));
      const path = tipPath(a.tip / 2, a.base / 2) + tipPath(b.tip / 2, b.base / 2) - at * Math.sin(angle);
      // (closer than their base circles' radii together, they can't roll at all)
      return { angle, path, crowded: at < bases };
    },
    room: (a, b, at) => [at - a.tip / 2 - b.root / 2, at - b.tip / 2 - a.root / 2],
    fouls: () => null,
    apart: (need) => `move the axes apart, to ${need} mm`,
    tight: (by, need) => `the axes are ${by} mm closer than these gears need (${need} mm)`,
    loose: (by, need) => `the axes are ${by} mm further apart than these gears need (${need} mm)`,
    turns: turned,
    tipAt: (g) => [g.tip / 2, 0, 0],
    rootAt: (g) => [Math.max(g.root, g.base) / 2, 0, 0],
    spread: (g) => g.tip / g.pitch,
  },
  internal: {
    says: 'a ring gear',
    mate: 'ring',
    model: internalModel,
    loops: (p) => internalProfile(p).loops,
    mating: (p) => internalProfile(p).loops[1],
    rack: false,
    side: -1,
    drives: false,
    sameHand: true,
    reaches: (g, O, spare) => (p) => d2(p, O) > (g.tip / 2 - spare) ** 2,
    called: (g) => `${g.teeth} (a ring)`,
    meets: (a, b) => {
      if (b.teeth <= a.teeth)
        refuse('gears.fit', `mesh: a ring of ${b.teeth} teeth can't hold a pinion of ${a.teeth}`, {
          field: 'b.teeth',
          got: b.teeth,
        });
      return { ...meetsAt(a, b.shift - a.shift, b.teeth - a.teeth), ratio: a.teeth / b.teeth };
    },
    rolls: (a, b, at) => {
      const rb1 = a.base / 2,
        rb2 = b.base / 2,
        angle = Math.acos(Math.min(1, (rb2 - rb1) / at));
      // (a ring's tip under its base circle doesn't roll)
      const path = tipPath(a.tip / 2, rb1) - tipPath(Math.max(b.tip / 2, rb2), rb2) + at * Math.sin(angle);
      return { angle, path, crowded: false };
    },
    // (its root less the pinion's far tip, and its own tips outside the pinion's roots)
    room: (a, b, at) => [b.root / 2 - at - a.tip / 2, b.tip / 2 - at - a.root / 2],
    fouls: ringFouls,
    apart: (need) => `bring the pinion's axis to ${need} mm from the ring's`,
    // (a pinion in a ring is tighter further from the ring's centre: moving it out pushes its teeth into the ring's)
    tight: (by, need) => `the pinion's axis is ${by} mm further from the ring's than these gears need (${need} mm)`,
    loose: (by, need) => `the pinion's axis is ${by} mm nearer the ring's than these gears need (${need} mm)`,
    turns: turned,
    tipAt: (g) => [g.tip / 2, 0, 0],
    rootAt: (g) => [g.root / 2, 0, 0],
    spread: (g) => g.tip / g.root,
  },
  rack: {
    says: 'a rack',
    mate: 'rack',
    model: rackModel,
    loops: (p) => rackProfile(p).loops,
    mating: (p) => rackProfile(p).loops[0],
    rack: true,
    side: 0,
    drives: false,
    sameHand: true,
    reaches:
      (g, O, spare) =>
      ([, y]) =>
        y < g.tipLine + spare,
    called: (g) => `a rack of ${g.teeth}`,
    // (the pinion's centre above the rack's pitch line, and mm of rack a turn)
    meets: (a) => ({
      angle: a.pressureAngle * DEG,
      need: a.pitch / 2 + a.shift * a.module,
      ratio: Math.PI * a.pitch,
    }),
    // (a rack's flanks keep their slope: moving the pinion off it shortens the rack's share of the path instead)
    rolls: (a, b, at) => {
      const al = a.pressureAngle * DEG,
        r = a.pitch / 2,
        own = tipPath(a.tip / 2, a.base / 2) - r * Math.sin(al);
      return { angle: al, path: own + (a.module * b.rack.addendum - (at - r)) / Math.sin(al), crowded: false };
    },
    room: (a, b, at) => [at - a.tip / 2 - b.rootLine, at - a.root / 2 - b.tipLine],
    fouls: () => null,
    apart: (need) => `lift the pinion's axis to ${need} mm from the rack's pitch line`,
    tight: (by, need) =>
      `the axes are ${by} mm closer than these gears need (${need} mm, centre to the rack's pitch line)`,
    loose: (by, need) => `the axes are ${by} mm further apart than these gears need (${need} mm)`,
    turns: (a, b, ratio) => `${fmt(ratio)} mm of rack a turn (${fmt(ratio / 360, 4)} mm a degree)`,
    tipAt: (g) => [0.5 * g.circularPitch, g.tipLine, 0],
    rootAt: (g) => [0.5 * g.circularPitch, g.rootLine, 0],
    spread: () => 1,
  },
});

/**
 * The entry of a gear's own kind, from its model (gearModel, internalModel or rackModel); null where it is no gear's
 * model (nothing, or a worm's).
 * @param {unknown} g @returns {GearKind | null}
 */
export const kindOf = (g) =>
  typeof g?.kind === 'string' && Object.hasOwn(GEAR_KINDS, g.kind) ? GEAR_KINDS[g.kind] : null;

/**
 * The kind of a pair's driven gear, from its parameters' kind: external (the default), internal or rack. Any other is
 * refused by name.
 * @param {string} what the function asking, for its message
 * @param {unknown} kind b.kind
 * @returns {GearKind & { kind: string }}
 */
export function gearKind(what, kind = 'external') {
  if (typeof kind !== 'string' || !Object.hasOwn(GEAR_KINDS, kind))
    refuse(
      'gears.kind',
      `${what}: b.kind is the driven gear's kind: ${Object.entries(GEAR_KINDS)
        .map(([k, v]) => `${k} (${v.says})`)
        .join(', ')}, or left out for an outer gear (got ${JSON.stringify(kind) ?? String(kind)})`,
      { field: 'b.kind', got: kind },
    );
  return { kind, ...GEAR_KINDS[kind] };
}
