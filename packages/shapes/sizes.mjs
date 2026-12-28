// The checks every helper makes of the sizes it is given, before it draws anything: a size missing, or not a number,
// or a range turned back, is refused with the helper's name and the field's, rather than reaching JSCAD and failing
// there in its own words ("size values must be positive"), or drawing something that is not what was meant. Every
// refusal carries a code, the field refused and the value it got: shapes.input for one thing given wrong, shapes.fit
// for sound sizes that do not go together.
import { refuse } from '@rulecad/variables';

// a value as it was given: a word in quotes, so "2" does not read as the number 2
const given = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));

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

/** r is a range [from, to] of two numbers, from below to. */
export function range(what, k, r) {
  if (!Array.isArray(r) || r.length !== 2 || !r.every((v) => typeof v === 'number' && Number.isFinite(v)))
    refuse('shapes.input', `${what}: ${k} is a range, [from, to] in mm (got ${JSON.stringify(r)})`, {
      field: k,
      got: r,
    });
  if (!(r[0] < r[1]))
    refuse('shapes.input', `${what}: ${k} runs from ${r[0]} to ${r[1]}: it needs a length, the lower end first`, {
      field: k,
      got: r,
    });
}
