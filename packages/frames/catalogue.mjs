// The rule sets @rulecad/frames reads, by name (rule-index.mjs, made by scripts/rule-index.mjs from @rulecad/rules:
// every profile, slot family, slot nut, bought fitting, rail, V-wheel and eccentric spacer, the bearings, rods, lead
// screws, belts, pulleys and motors its guides and drives read, the threads their bores tap to and the materials they
// name). Each set is loaded when asked (issue #509): `await load(['profile-2020-misumi-hfs5'])` loads that profile
// and every set it names (its slot family, its material, the thread its bore taps to, here and in @rulecad/fixings),
// and the calls read it from then on as they always have. A call on a set not loaded yet is refused with the code
// rules.not-loaded, naming the load to make first. Only the vocabulary every call reads, the printed plastics and the
// one outline the kit draws itself are imported up front.
import { INDEX } from './rule-index.mjs';
import { ruleCatalogue, fixingsRuleSets } from '@rulecad/fixings/internal';
import pla from '@rulecad/rules/pla.mjs';
import petg from '@rulecad/rules/petg.mjs';
import o_profile_custom from '@rulecad/rules/outlines/profile-custom.mjs';
import vocabulary from '@rulecad/rules/vocabulary.mjs';

/** The names a profile, a slot and a slot nut are written in: the fields of vocabulary.json. @type {Record<string, { unit?: string, choice?: string[], list?: boolean, says: string }>} */
export const FIELDS = vocabulary.fields;

const catalogue = ruleCatalogue({ pkg: 'frames', index: INDEX, preloaded: [pla, petg], follows: [fixingsRuleSets] });
/**
 * Every rule set frames knows, by its name: a loaded set; a refusal (rules.not-loaded) for one not loaded yet; nothing
 * for a name frames does not read. Listing them all (Object.values) is refused until every one is loaded: a call that
 * looks through a part's sets reads them with `every`.
 * @type {Record<string, { name: string, part?: string, rules: Record<string, any>, variants?: Record<string, any> }>}
 */
export const SETS = catalogue.SETS;
/**
 * The sets of one part (profile, slot, slot_nut, ...), refused unless all are loaded.
 * @type {(part: string, call: string) => { name: string, part?: string, rules: Record<string, any>, variants?: Record<string, any> }[]}
 */
export const every = catalogue.every;
/**
 * A set if it is loaded, else undefined: for a call that only compares a set of your own with the kit's.
 * @type {(name: string) => { name: string, part?: string, rules: Record<string, any>, variants?: Record<string, any> } | undefined}
 */
export const peek = catalogue.peek;
/** The names of the sets frames reads (of one part), loaded or not. */
export const setNames = catalogue.names;
/**
 * The name of the kit's thread set for a thread as written, found by the thread the index says each set is for
 * (loaded or not), or undefined.
 * @param {(thread: string) => boolean} same whether a set's thread is the one asked for @returns {string | undefined}
 */
export const threadSetName = (same) => catalogue.names('thread').find((n) => same(catalogue.entry(n).thread));
/**
 * Refuses (rules.not-loaded), naming every one at once, unless each thread set a call may try is loaded: for a call
 * that tries threads in turn (the largest slot nut from M10 down, an end bore's screw from M3 up).
 * @param {string[]} threads as written ('M2.5', 'M10') @param {string} call
 */
export const needThreads = (threads, call) =>
  catalogue.need(
    threads.map((t) => threadSetName((x) => x.toUpperCase() === String(t).toUpperCase())).filter(Boolean),
    call,
  );
/** The kit's own outlines, by the name of the set each belongs to (rules/outlines/<name>.json). @type {Record<string, { name?: string, source: string, licence: string, loops: number[][][] }>} */
export const OUTLINES = { 'profile-custom': o_profile_custom };

/**
 * Loads rule sets of the kit's for frames' calls to read: each named (as @rulecad/rules names it:
 * 'profile-2020-misumi-hfs5', 'slot-nut-6-misumi-m5-slide-in'), every set of a part named ('profile', 'slot_nut'), or
 * every set frames reads when given nothing; and every set those name, in frames and in @rulecad/fixings (a slot nut's
 * slot and thread, a profile's material). Calls made before a set they read is loaded are refused (rules.not-loaded).
 * A name frames does not read is refused (rules.unknown) and nothing is fetched: a rule set of your own is handed to
 * the call that reads it ({ sets }), not loaded.
 * @param {string | string[]} [names] @returns {Promise<string[]>} the names of frames' sets loaded
 */
export const load = (names) => catalogue.load(names);
/**
 * Whether one of frames' rule sets is loaded.
 * @param {string} name @returns {boolean}
 */
export const isLoaded = (name) => catalogue.isLoaded(name);
/**
 * The names of the rule sets frames reads, loaded or not: all, or one part's ('profile', 'slot', 'slot_nut').
 * @param {string} [part] @returns {string[]}
 */
export const ruleSets = (part) => catalogue.names(part);
