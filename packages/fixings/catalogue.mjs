// The thread sets @rulecad/fixings sizes a fixing from, by name (rule-index.mjs, made by scripts/rule-index.mjs from
// @rulecad/rules). Each is loaded when asked (issue #509): `await load(['m3'])` before fixingModel('M3x12 cap'),
// hole('M3') or any call that reads the M3 set; a call on a thread not loaded yet is refused with the code
// rules.not-loaded, naming the load to make first. The index says each set's thread without loading it, so threads()
// lists them all and a thread is found by how it is written ('M3', '1/4-20') before its set is loaded.
import { INDEX } from './rule-index.mjs';
import { ruleCatalogue } from './rule-sets.mjs';
import m3 from '@rulecad/rules/m3.mjs';

/**
 * fixings' catalogue of thread sets: frames and motors follow it, so a set of theirs naming M5 loads fixings' m5.
 * @type {ReturnType<typeof ruleCatalogue>}
 */
// (M3, the kit's most common screw, is imported up front: @rulecad/flexures' clicks are screwed down with it, and
// cannot wait for a load)
export const fixingsRuleSets = ruleCatalogue({ pkg: 'fixings', index: INDEX, preloaded: [m3] });

/**
 * Loads the kit's thread sets for fixings' calls to read: each named as @rulecad/rules names it ('m3', 'unc_1_4_20'),
 * every thread when given 'thread' or nothing. Calls made before the set they read is loaded are refused
 * (rules.not-loaded). A name fixings does not read is refused (rules.unknown) and nothing is fetched: a thread set of
 * your own is handed to the call ({ sets }), not loaded.
 * @param {string | string[]} [names] @returns {Promise<string[]>} the names loaded
 */
export const load = (names) => fixingsRuleSets.load(names);
/**
 * Whether one of fixings' thread sets is loaded.
 * @param {string} name @returns {boolean}
 */
export const isLoaded = (name) => fixingsRuleSets.isLoaded(name);
/**
 * The names of the thread sets fixings reads, loaded or not.
 * @returns {string[]}
 */
export const ruleSets = () => fixingsRuleSets.names();
