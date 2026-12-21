// A figure read from a design's file, held to the range it makes sense in, before anything is worked out from it: a
// typo or a slip of unit (a lead screw of diameter 0, a duty of 5, a frame limit of 0) is refused by the file and field
// it was read from, never carried on into a confident nonsense finding ("-1070227324049060100 N", "Infinity times
// over"). The words are the screw check's (@rulecad/fixings/check): `${what}: "length" is the screw's length, above 0 mm (got 0)` (issue #524).

const shown = (v) => (typeof v === 'number' ? String(v) : (JSON.stringify(v) ?? String(v)));
const unitOf = (unit) => (unit ? ` ${unit}` : '');

/**
 * A figure that must be a number above 0, as given: refused otherwise, naming where it was read and what it is.
 * @param {unknown} v the figure as read (a number, or what an expression came to)
 * @param {string} what where it was read: the file and the entry (`projects/a/assemblies/b.json: item m: motor`)
 * @param {string} field its field, as the file names it (`current`, `leadscrew.diameter`)
 * @param {string} meaning what it is, in words (`the current the driver is set to`)
 * @param {string} [unit] its unit, as said after the figure (`A`, `mm`)
 * @returns {number} the figure
 */
export function positive(v, what, field, meaning, unit) {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
  throw new Error(`${what}: "${field}" is ${meaning}, above 0${unitOf(unit)} (got ${shown(v)})`);
}

/**
 * A figure that must be a number in a range, as given: refused otherwise, naming where it was read and what it is.
 * @param {unknown} v the figure as read
 * @param {[number, number]} range the least and the most it may be (Infinity: no most)
 * @param {string} what where it was read, as positive() takes it
 * @param {string} field its field, as the file names it
 * @param {string} meaning what it is, in words
 * @param {{ unit?: string, above?: boolean }} [options] `unit`: its unit; `above`: the least is not itself allowed
 *   (a duty above 0, up to 1)
 * @returns {number} the figure
 */
export function within(v, [lo, hi], what, field, meaning, { unit, above = false } = {}) {
  if (typeof v === 'number' && Number.isFinite(v) && (above ? v > lo : v >= lo) && v <= hi) return v;
  const range =
    hi === Infinity
      ? `${above ? 'above ' : ''}${lo}${unitOf(unit)}${above ? '' : ' or more'}`
      : above
        ? `above ${lo}${unitOf(unit)}, up to ${hi}${unitOf(unit)}`
        : `${lo} to ${hi}${unitOf(unit)}`;
  throw new Error(`${what}: "${field}" is ${meaning}, ${range} (got ${shown(v)})`);
}
