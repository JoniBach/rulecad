// A part's rule set by name, for the guides and drives that read one (a belt, a pulley, a rod, a bearing, a V-wheel):
// a set of your own where the call was given one, else the kit's, and refused by name where it is not a set of the part
// asked for. belts.mjs, rods.mjs and wheels.mjs each had a copy of this.
import { SETS, setNames } from './catalogue.mjs';
import { shown } from '@rulecad/fixings/internal';
import { refuse } from '@rulecad/fea';

/**
 * The names of the kit's sets of a part, in order (by its index: loaded or not).
 * @param {string} part @returns {string[]}
 */
export const known = (part) => setNames(part).sort();

// the sets read from given (given.sets, else given.load) rather than the kit's: a layout says which, so that a finding
// can say whose figure it took (a workspace's own copy, measured, or the kit's)
const OWN_SETS = new WeakSet();
/**
 * Whether a set was read from given (a workspace's own copy) rather than the kit.
 * @param {object} s a set, as setOf gave it @returns {boolean}
 */
export const ownSet = (s) => OWN_SETS.has(s);

/** @typedef {{ name: string, part?: string, rules: Record<string, any>, variants?: Record<string, any> }} PartSet */
/**
 * A part's rule set: given.sets first, then given.load, then the kit's; refused where it is not a set of the part.
 * @param {string} what the call asking, for its message
 * @param {string} part the part its set is of: 'belt', 'linear_bearing'
 * @param {string | PartSet | null | undefined} set its name or, where objects is true, the set itself
 * @param {{ key?: string, given?: { sets?: Record<string, PartSet>, load?: (name: string) => PartSet | undefined } | null, objects?: boolean }} [o]
 *   key: the option it was given as (default: the part); given: rule sets of your own, left out where the call takes
 *   the kit's only; objects: whether the set itself may be given in place of its name
 * @returns {PartSet} the set
 */
export function setOf(what, part, set, { key = part, given = null, objects = false } = {}) {
  const whole = objects && typeof set !== 'string',
    mine = whole ? null : (given?.sets?.[set] ?? given?.load?.(set)),
    s = whole ? set : (mine ?? SETS[String(set ?? '').toLowerCase()]);
  if (!s?.rules || s.part !== part) {
    const names = known(part).join(', ') || 'none',
      kind = `${key} is a ${part.replace('_', ' ')}'s rule set`,
      says = objects
        ? `${kind} or its name: ${names}`
        : `${kind}, one of ${names}${given ? `, or a rule set of your own whose part is ${part}` : ''}`;
    refuse('frames.input', `${what}: ${says} (got ${shown(set)})`, { field: objects ? 'set' : key, got: set });
  }
  if (mine && typeof mine === 'object') OWN_SETS.add(mine);
  return s;
}
