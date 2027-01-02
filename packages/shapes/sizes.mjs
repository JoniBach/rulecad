// The checks every helper makes of the sizes it is given, before it draws anything: a size missing, or not a number,
// or a range turned back, is refused with the helper's name and the field's, rather than reaching JSCAD and failing
// there in its own words ("size values must be positive"), or drawing something that is not what was meant. Every
// refusal carries a code, the field refused and the value it got: shapes.input for one thing given wrong, shapes.fit
// for sound sizes that do not go together.
import jscad from '@jscad/modeling';
import { refuse } from '@rulecad/variables';

// a value as it was given: a word in quotes, so "2" does not read as the number 2
const given = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));
/**
 * A list, or what came where one goes, as a message shows it: a number as itself (JSON writes NaN as null).
 * @param {unknown} v
 * @returns {string}
 */
export const shown = (v) =>
  typeof v === 'number' || typeof v === 'bigint'
    ? String(v)
    : Array.isArray(v)
      ? `[${v.map(shown).join(',')}]`
      : (JSON.stringify(v) ?? String(v));

/**
 * A helper's options, or its sizes given as one object: `o` as it is, or refused where it is nothing.
 * @template T
 * @param {string} what @param {T} o @param {string} [field]
 * @returns {NonNullable<T>}
 */
export function optionsOf(what, o, field = 'options') {
  if (o == null)
    refuse('shapes.input', `${what}: give its sizes and options as an object, { name: value } (got ${o})`, {
      field,
      got: o,
    });
  return /** @type {NonNullable<T>} */ (o);
}

/**
 * What JSCAD draws or measures from `got`: where it refuses, in its own words, the refusal carries the field too.
 * @template T
 * @param {string} field @param {unknown} got @param {() => T} draw
 * @returns {T}
 */
export function byJscad(field, got, draw) {
  try {
    return draw();
  } catch (e) {
    return refuse('shapes.input', e.message, { field, got, cause: e });
  }
}

// (a list with anything in it that is no finite number)
const notNumbers = (l) => Array.isArray(l) && Array.from(l).some((v) => !Number.isFinite(v));

/**
 * A piece moved to `at`, the point a helper was given: refused as `at` where JSCAD cannot move by it, or would move it
 * to where no number is.
 * @template T
 * @param {number[]} at @param {T} g
 * @returns {T}
 */
export function placed(at, g) {
  if (notNumbers(at))
    refuse('shapes.input', `at is a point in numbers, [x, y, z] in mm (got ${shown(at)})`, { field: 'at', got: at });
  return byJscad('at', at, () => jscad.transforms.translate(/** @type {any} */ (at), g));
}

// More of anything than this is a slip (a pitch in the wrong unit, a count worked out from 1 / 0), and drawing it runs
// the program out of memory
const MOST = 10_000;

/**
 * `segments` faces round a circle: refused where it is no number, or too many to draw. (Too few is JSCAD's to refuse.)
 * @param {string} what @param {unknown} segments
 * @returns {void}
 */
export function sides(what, segments) {
  if (!Number.isFinite(segments) || Number(segments) > MOST)
    refuse(
      'shapes.input',
      `${what}: segments is a number of faces round a circle, ${MOST} at most (got ${shown(segments)})`,
      {
        field: 'segments',
        got: segments,
      },
    );
}

/**
 * o's field is how many of a thing to draw: a whole number, 1 or more, and not too many to draw.
 * @param {string} what @param {Record<string, unknown>} o
 * @returns {void}
 */
export function counts(what, o) {
  for (const [k, v] of Object.entries(o))
    if (!(Number.isInteger(v) && Number(v) >= 1 && Number(v) <= MOST))
      refuse('shapes.input', `${what}: ${k} is a whole number, 1 to ${MOST} (got ${given(v)})`, { field: k, got: v });
}

/**
 * How many steps of `step` go along `length`: refused, by the step's name, where they are too many to draw.
 * @param {string} what @param {string} field @param {number} step @param {number} length
 * @returns {number}
 */
export function stepsIn(what, field, step, length) {
  const n = Math.floor(length / step);
  if (!(n <= MOST))
    refuse('shapes.input', `${what}: a ${field} of ${step} mm is over ${MOST} of them in ${length} mm`, {
      field,
      got: step,
    });
  return n;
}

/** Each of o's fields is a length above 0 mm, and finite; `what` names the helper in the message. */
export function sizes(what, o) {
  for (const [k, v] of Object.entries(o))
    if (!(Number.isFinite(v) && v > 0))
      refuse('shapes.input', `${what}: ${k} is a size above 0 mm (got ${given(v)})`, { field: k, got: v });
}

/** Each of o's fields is a finite length of 0 mm or more (a slope, a round, a clearance that may be none). */
export function atLeast0(what, o) {
  for (const [k, v] of Object.entries(o))
    if (!(Number.isFinite(v) && v >= 0))
      refuse('shapes.input', `${what}: ${k} is 0 mm or more (got ${given(v)})`, { field: k, got: v });
}

/**
 * at is a point, a list of numbers, `least` of them or more: for a helper that adds to it before JSCAD sees it.
 * @param {string} what @param {unknown} at @param {number} [least]
 * @returns {void}
 */
export function point(what, at, least = 0) {
  if (!Array.isArray(at) || at.length < least || notNumbers(at))
    refuse('shapes.input', `${what}: at is a point, [x, y, z] in mm (got ${shown(at)})`, { field: 'at', got: at });
}

/** r is a range [from, to] of two numbers, from below to. */
export function range(what, k, r) {
  if (!Array.isArray(r) || r.length !== 2 || !r.every((v) => typeof v === 'number' && Number.isFinite(v)))
    refuse('shapes.input', `${what}: ${k} is a range, [from, to] in mm (got ${shown(r)})`, {
      field: k,
      got: r,
    });
  if (!(r[0] < r[1]))
    refuse('shapes.input', `${what}: ${k} runs from ${r[0]} to ${r[1]}: it needs a length, the lower end first`, {
      field: k,
      got: r,
    });
}
