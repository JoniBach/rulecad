// How the kit's libraries refuse what they are given, written once (issue #481): @rulecad/fea, @rulecad/flexures,
// @rulecad/topopt, @rulecad/frames, @rulecad/gears and @rulecad/pcb all throw through refuse(), so a program can tell
// what was refused and why without reading the words. fea.mjs offers both functions; the others import them from
// '@rulecad/fea'. It imports nothing, so it runs anywhere.

// The most of a value a message shows, in characters: a grid or a system handed in wrong is thousands
const SHOWN = 200;

/**
 * A value as a message shows it: a string in quotes, NaN as "NaN, not a number" (JSON would print it as null, so a size
 * worked out wrong read "got null"), Infinity and -Infinity as they are, "nothing" for a value left out, anything else
 * as JSON (its first 200 characters); never itself an error (a loop of objects or a BigInt can't be JSON).
 * @param {unknown} v
 * @returns {string}
 */
export function said(v) {
  if (v === undefined) return 'nothing';
  if (typeof v === 'number' && Number.isNaN(v)) return 'NaN, not a number';
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  try {
    const text = JSON.stringify(v, (_, x) => (typeof x === 'number' && !Number.isFinite(x) ? `\u0000${x}` : x));
    if (text === undefined) return String(v);
    const shown = text.replace(/"\\u0000(NaN|-?Infinity)"/g, '$1');
    return shown.length > SHOWN ? `${shown.slice(0, SHOWN - 3)}...` : shown;
  } catch {
    return typeof v === 'object' ? 'an object it cannot show' : typeof v;
  }
}

/**
 * What a refusal carries for programs, beside its words.
 * @typedef {{ field: string, got?: unknown, [more: string]: unknown }} Refused
 *   field: the input refused, by name ('length', 'printer', 'loads[2].force'; the whole input as 'sizes', 'input' or
 *   the like); got: the value refused, as it was given (undefined where it was left out); more: anything else that
 *   helps, such as the key nearest a misspelt one (suggest)
 */

/**
 * Refuses input: throws an Error whose message is `text`, in plain words for people, and which carries for programs
 * a `code` (what kind of fault, the same whatever the words say: 'flexure.size', 'fea.grid', 'topopt.filter'), the
 * `field` refused and the value it `got`. A program branches on `code` and `field`, never on the words, which may
 * change.
 * @param {string} code what was refused: '<package>.<what>'
 * @param {string} text what is wrong and what to give instead
 * @param {Refused} refused the field refused and the value it got, and anything else worth carrying
 * @returns {never}
 */
export function refuse(code, text, { field, got, ...more }) {
  const e = Object.assign(new Error(text), { code, field, got, ...more });
  // (a stack keeps ten calls: this one is left out, so there is room for the line of the design that asked)
  Error.captureStackTrace?.(e, refuse);
  throw e;
}
