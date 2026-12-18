// The kinds of gear the driven one of a pair may be, each in one entry: how it is modelled and drawn, and how it sits
// against the driver. contact() and diagram() read a pair's driven gear through this table, so a kind with no entry is
// refused by name rather than taken for an outer gear, and a new kind is one entry here.
import { gearModel, internalModel, rackModel, spurProfile, internalProfile, rackProfile } from './core.mjs';

/**
 * @typedef {{ says: string, model: (p: object) => object, loops: (p: object) => number[][][],
 *   mating: (p: object) => number[][], rack: boolean, side: number,
 *   reaches: (g: object, centre: number[] | null, spare: number) => (p: number[]) => boolean,
 *   called: (g: object) => string }} GearKind
 */

const d2 = ([x, y], [px, py]) => (x - px) ** 2 + (y - py) ** 2;

/**
 * Each kind of driven gear: says, what it is called in a message; model, its numbers (gearModel, internalModel or
 * rackModel); loops, its outline's loops as drawn; mating, the loop its teeth are on; rack, whether it slides rather
 * than turns; side, which side of the driver's axis its own centre is (1: across the pitch point, an outer gear; -1:
 * behind the driver, a ring round it; 0: a rack, which has none); reaches, whether a point lies where its teeth reach
 * (inside its tip circle, outside a ring's, under a rack's tip line, with spare to spare); called, the pair's title
 * says it so.
 * @type {Readonly<Record<string, GearKind>>}
 */
export const GEAR_KINDS = Object.freeze({
  external: {
    says: 'an outer gear',
    model: gearModel,
    loops: (p) => spurProfile(p).loops,
    mating: (p) => spurProfile(p).loops[0],
    rack: false,
    side: 1,
    reaches: (g, O, spare) => (p) => d2(p, O) < (g.tip / 2 + spare) ** 2,
    called: (g) => `${g.teeth}`,
  },
  internal: {
    says: 'a ring gear',
    model: internalModel,
    loops: (p) => internalProfile(p).loops,
    mating: (p) => internalProfile(p).loops[1],
    rack: false,
    side: -1,
    reaches: (g, O, spare) => (p) => d2(p, O) > (g.tip / 2 - spare) ** 2,
    called: (g) => `${g.teeth} (a ring)`,
  },
  rack: {
    says: 'a rack',
    model: rackModel,
    loops: (p) => rackProfile(p).loops,
    mating: (p) => rackProfile(p).loops[0],
    rack: true,
    side: 0,
    reaches:
      (g, O, spare) =>
      ([, y]) =>
        y < g.tipLine + spare,
    called: (g) => `a rack of ${g.teeth}`,
  },
});

/**
 * The kind of a pair's driven gear, from its parameters' kind: external (the default), internal or rack. Any other is
 * refused by name.
 * @param {string} what the function asking, for its message
 * @param {unknown} kind b.kind
 * @returns {GearKind & { kind: string }}
 */
export function gearKind(what, kind = 'external') {
  if (typeof kind !== 'string' || !Object.hasOwn(GEAR_KINDS, kind))
    throw new Error(
      `${what}: b.kind is the driven gear's kind: ${Object.entries(GEAR_KINDS)
        .map(([k, v]) => `${k} (${v.says})`)
        .join(', ')}, or left out for an outer gear (got ${JSON.stringify(kind) ?? String(kind)})`,
    );
  return { kind, ...GEAR_KINDS[kind] };
}
