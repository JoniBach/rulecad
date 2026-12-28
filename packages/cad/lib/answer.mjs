// What `cad … --json` answers, in one shape for every program that reads it (issue #504): the format and its version,
// and each finding in the kit's one shape. The shapes are published as schemas/check-output.schema.json and
// schemas/finding.schema.json; test/json-output.test.mjs holds the answers to them.

/**
 * The name and version of the --json answers' shape, as each answer's `format` says it. The version goes up when a key
 * is taken away or renamed, or a key's meaning changes; a key added leaves it as it is (README: "What --json answers").
 */
export const FORMAT = 'rulecad.check/1';

const isBox = (v) =>
  v != null && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.lo) && Array.isArray(v.hi);

/**
 * A finding in the kit's one shape: `at` is always a point (or a named place), `box` the space it covers. A finding
 * that gives a box as its `at` ({ lo, hi }, as some packages' checks still do) answers with that box as `box` and its
 * middle as `at`, so a program reads one shape whichever check gave it.
 * @param {import('../finding-type.mjs').Finding} f @returns {import('../finding-type.mjs').Finding}
 */
export function oneShape(f) {
  if (!isBox(f?.at)) return f;
  const { at, ...rest } = f;
  return { ...rest, at: at.lo.map((x, k) => (x + at.hi[k]) / 2), box: rest.box ?? at };
}
