// How @rulecad/model-link refuses what it is given: the error @rulecad/fea's refuse() gives (packages/fea/refuse.mjs),
// kept here as a copy because this package depends on no other. It imports nothing, so it runs anywhere.

/**
 * Refuses input: throws an Error whose message is `text`, in plain words for people, and which carries for programs a
 * `code` (listed in codes.mjs), the `field` refused and the value it `got`.
 * @param {string} code what was refused: 'link.<what>'
 * @param {string} text what is wrong and what to give instead
 * @param {{ field: string, got?: unknown, [more: string]: unknown }} refused the field refused and the value it got
 * @returns {never}
 */
export function refuse(code, text, { field, got, ...more }) {
  throw Object.assign(new Error(text), { code, field, got, ...more });
}

/**
 * What a value is, in a word or two, for a message: "nothing", "null", "a list", "an object", "text", "a number".
 * @param {unknown} v
 * @returns {string}
 */
export function kindOf(v) {
  if (v === undefined) return 'nothing';
  if (v === null) return 'null';
  if (Array.isArray(v)) return v.length ? 'a list' : 'an empty list';
  if (typeof v === 'object') return 'an object';
  return typeof v === 'string' ? 'text' : `a ${typeof v}`;
}
