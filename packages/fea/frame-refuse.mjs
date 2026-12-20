// How a frame refuses what it is given: the error it throws (code fea.frame.<what>, through the kit's one refuse()),
// how a value is shown in a message, and a key it does not know, refused by name with the nearest it does know.
// frame.mjs and sizing.mjs share them; the package does not offer this module (it is not in package.json's exports).
import { refuse as refuseAny, said } from './refuse.mjs';

export { said };

/**
 * Throws an error with code fea.frame.<code> and the message given, carrying the field refused, the value it got and
 * `more`'s other keys too (refuse.mjs).
 * @param {string} code @param {string} text @param {import('./refuse.mjs').Refused} more @returns {never}
 */
export const refuse = (code, text, more) => refuseAny(`fea.frame.${code}`, text, more);
/**
 * A point or direction: three finite numbers, in a list or a typed array.
 * @param {any} v @returns {boolean}
 */
export const isVec3 = (v) =>
  (Array.isArray(v) || ArrayBuffer.isView(v)) &&
  v.length === 3 &&
  Number.isFinite(v[0]) &&
  Number.isFinite(v[1]) &&
  Number.isFinite(v[2]);
// How many one-letter changes (put in, take out, or swap one for another) turn a into b: Levenshtein's distance
const edits = (a, b) => {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
};
// the known key a misspelt one is nearest, if it is near enough to be what was meant (a change for every three letters)
const nearest = (key, known) => {
  let best = null,
    least = Infinity;
  for (const k of known) {
    const d = edits(key.toLowerCase(), k.toLowerCase());
    if (d < least) {
      least = d;
      best = k;
    }
  }
  return least <= Math.max(1, Math.round(key.length / 3)) ? best : null;
};
/**
 * A key a frame does not know is refused, never passed over: a frame given `load:` for `loads:` would not move, and
 * read as perfectly stiff. `what` names the object ("a frame", "statics"), and the nearest known key is suggested.
 * @param {object} o @param {string[]} known @param {string} what
 */
export const onlyKeys = (o, known, what) => {
  for (const k of Object.keys(o))
    if (!known.includes(k)) {
      const guess = nearest(k, known);
      refuse(
        'input',
        `${what} has no "${k}"${guess ? ` (did you mean "${guess}"?)` : ''}: it takes ${known.join(', ')}`,
        { field: k, got: o[k], key: k, ...(guess ? { suggest: guess } : {}) },
      );
    }
};
/**
 * The options of a call: an object (none if left out) with only the keys it knows.
 * @param {any} o @param {string[]} known @param {string} what @returns {any}
 */
export const options = (o, known, what) => {
  if (o === undefined) return {};
  if (!o || typeof o !== 'object' || Array.isArray(o))
    refuse('input', `${what} takes its options as an object, { ${known.join(', ')} }: got ${said(o)}`, {
      field: 'options',
      got: o,
    });
  onlyKeys(o, known, what);
  return o;
};
