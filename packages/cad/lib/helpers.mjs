// The small helpers cad's commands share: a length as a message says it, a part's name read the same way by every
// check, and the few sums on 3D vectors. Each is written here once (issue #469): copies in single files had drifted
// apart, one splitting a name on '.' only, and mm saying three decimals in some files and two in others. The lint
// (eslint.config.mjs) refuses a new copy of any of them in packages/cad/lib.
//
// A length in a message: mm says three decimals and mm2 two, the same pair @rulecad/fixings, @rulecad/frames and
// @rulecad/motors use (fixings' util.mjs). Each file keeps the places its messages always had; a file whose messages
// say two imports mm2 as its mm. Both take one argument only, so lengths.map(mm) reads every length: map hands a
// second argument, the index, which a places argument would take for the decimals.
import { passOn as passOnCoded } from '@rulecad/fixings/internal';

export { mm, mm2, fixed, reason } from '@rulecad/fixings/internal';

/**
 * Refuses again, under cad's own words, what a function cad called refused (issue #482): the refusals of the kit's
 * libraries (@rulecad/fixings, @rulecad/frames, @rulecad/variables, @rulecad/gears) carry a code, the field refused and
 * the value got, and the new error keeps them, so a program reading cad's answer (--json) sees `frames.name` rather
 * than `cad.refused`. An error with no code (one of cad's own with none yet) is refused in the same words with none.
 * The words without the refusing function's name are `reason(e, 'beamModel')`.
 * @param {unknown} e the error caught @param {string} text the new words
 * @returns {never}
 */
export function passOn(e, text) {
  if (typeof (/** @type {any} */ (e)?.code) === 'string') passOnCoded(e, text);
  throw new Error(text, { cause: e });
}

/**
 * Whether a placed part answers to a name: its own name, its item's, its leaf's, or a name under it ("arm" names
 * "arm.body").
 * @param {{ name: string, leaf?: string, item?: string }} p @param {string} n @returns {boolean}
 */
export const isNamed = (p, n) => p.name === n || p.leaf === n || p.item === n || p.name.startsWith(`${n}.`);

/**
 * The item a name or an address is on: what comes before its first '.' or '@' ("x1.top@80" is on x1).
 * @param {unknown} n @returns {string}
 */
export const top = (n) => String(n).split(/[.@]/)[0];

/** @param {number[]} a @param {number[]} b @returns {number} the dot product of two 3D vectors */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param {number[]} a @param {number[]} b @returns {number[]} a less b */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param {number[]} a @param {number[]} b @param {number} [k] @returns {number[]} a plus k times b (k 1 by default) */
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** @param {number[]} a @param {number} k @returns {number[]} a times k */
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** @param {number[]} a @param {number[]} b @returns {number[]} the cross product a × b */
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** @param {number[]} a @returns {number} a 3D vector's length */
export const norm = (a) => Math.hypot(a[0], a[1], a[2]);
/**
 * A vector of length 1 the same way as v (a zero vector gives NaNs: callers check first).
 * @param {number[]} v @returns {number[]}
 */
export const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
};
