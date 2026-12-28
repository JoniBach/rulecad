// The motors and stepper drivers @rulecad/motors models, by name (rule-index.mjs, made by scripts/rule-index.mjs from
// @rulecad/rules). Each set is loaded when asked (issue #509): `await load(['nema17'])` before motorModel('nema17'),
// and the thread its mounting screws take is loaded in @rulecad/fixings with it. A call on a motor or a driver not
// loaded yet is refused with the code rules.not-loaded, naming the load to make first. The index says each motor's
// variants without loading it, so a motor is found by a variant's name ('17HS4401') before its set is loaded.
import { INDEX } from './rule-index.mjs';
import { ruleCatalogue, fixingsRuleSets } from '@rulecad/fixings/internal';

/**
 * The catalogue over the index (internal).
 * @type {ReturnType<typeof import('@rulecad/fixings/internal').ruleCatalogue>}
 */
export const catalogue = ruleCatalogue({ pkg: 'motors', index: INDEX, follows: [fixingsRuleSets] });

/**
 * Loads the kit's motors and drivers for motors' calls to read: each named as @rulecad/rules names it ('nema17',
 * 'tmc2209'), every one of a part ('motor', 'driver'), or every set when given nothing; and the threads their screws
 * take, in @rulecad/fixings. Calls made before a set they read is loaded are refused (rules.not-loaded). A name motors
 * does not read is refused (rules.unknown) and nothing is fetched: a motor of your own is handed in as its rule set.
 * @param {string | string[]} [names] @returns {Promise<string[]>} the names of motors' sets loaded
 */
export const load = (names) => catalogue.load(names);
/**
 * Whether one of motors' rule sets is loaded.
 * @param {string} name @returns {boolean}
 */
export const isLoaded = (name) => catalogue.isLoaded(name);
/**
 * The names of the rule sets motors reads, loaded or not: all, or one part's ('motor', 'driver').
 * @param {string} [part] @returns {string[]}
 */
export const ruleSets = (part) => catalogue.names(part);
