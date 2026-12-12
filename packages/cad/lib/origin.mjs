// Where an entry of an expanded assembly came from, for refusals that name it by the user's own file (issue #524).
// A module of its own, with no imports, so that every part of the build that names an entry can read it.

/**
 * Where a fasten or join entry of an expanded assembly came from, kept on the entry under this symbol (spread copies
 * keep it; the file written out, which JSON.stringify makes, does not): { index } for the assembly's own, its place in
 * the file as written; { frame: true, index } for one a generated frame adds, its place among those. The frame's
 * entries go before the assembly's own, so without it a refusal numbered the user's only join "join 17" (issue #524).
 */
export const ORIGIN = Symbol('origin');

/**
 * An entry's name in a refusal: "fasten 1" by its place in the assembly's file, "the generated frame's fasten 2" for
 * one the frame adds, or by its place in the list as built where neither is known (no frame: the two are the same).
 * @param {any} x the entry @param {string} list fasten or join @param {number} k its index in the list as built
 * @returns {string}
 */
export function entryName(x, list, k) {
  const o = x && typeof x === 'object' ? x[ORIGIN] : null;
  if (!o) return `${list} ${k + 1}`;
  return o.frame ? `the generated frame's ${list} ${o.index + 1}` : `${list} ${o.index + 1}`;
}
