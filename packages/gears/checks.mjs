// Refusing what isn't a gear: the checks every part of the package makes on what it is given, each naming the
// parameter, what it should be and what came; and the two small sums the modules share (fmt, involute). Not part of the
// package's public face (gears.mjs doesn't export it): core.mjs, planetary.mjs and worm.mjs share it, so a worm's
// pressure angle is refused as a gear's is.

/** @param {unknown} x */
export const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
/** What came, as a message shows it: NaN and Infinity as themselves (JSON writes them as null). @param {unknown} v */
export const shown = (v) =>
  v === undefined ? 'nothing' : typeof v === 'number' && !Number.isFinite(v) ? String(v) : JSON.stringify(v);
/** A size above 0, by name. @param {string} what @param {string} k @param {unknown} v @returns {number} */
export function size(what, k, v) {
  if (!(isNum(v) && v > 0)) throw new Error(`${what}: ${k} is a size above 0 (got ${shown(v)})`);
  return v;
}
/** A whole number of least or more. @param {string} what @param {string} k @param {unknown} v @param {number} least @returns {number} */
export function whole(what, k, v, least) {
  if (!(Number.isInteger(v) && v >= least))
    throw new Error(`${what}: ${k} is a whole number of ${least} or more (got ${shown(v)})`);
  return v;
}
/** A number from lo to hi. @param {string} what @param {string} k @param {unknown} v @param {number} lo @param {number} hi @param {string} [unit] @returns {number} */
export function between(what, k, v, lo, hi, unit = '') {
  if (!(isNum(v) && v >= lo && v <= hi))
    throw new Error(`${what}: ${k} is a number from ${lo} to ${hi}${unit} (got ${shown(v)})`);
  return v;
}
/** 0 or more. @param {string} what @param {string} k @param {unknown} v @returns {number} */
export function atLeast0(what, k, v) {
  if (!(isNum(v) && v >= 0)) throw new Error(`${what}: ${k} is 0 or more (got ${shown(v)})`);
  return v;
}

/** How far a solid's flat faces may stray from the true curves unless its `tolerance` says otherwise, mm. */
export const TOLERANCE = 0.01;
/**
 * The tolerance a gear's parameters ask for: mm, from 0.001 (finer than any printer) to 0.1 (coarser shows on the
 * teeth); or, given none, the default (a solid's) or null (an outline's, drawn finely). Checked here, not with the
 * shared parameters (common): planetary() takes a `tolerance` of its own, a ratio's.
 * @param {string} what @param {{ tolerance?: number } | null | undefined} p @param {number | null} [otherwise]
 * @returns {number | null}
 */
export function toleranceOf(what, p, otherwise = TOLERANCE) {
  if (p?.tolerance == null) return otherwise;
  const says = ' mm (how far the drawn teeth may stray from their true curves)';
  return between(what, 'tolerance', p.tolerance, 0.001, 0.1, says);
}

/** A number as a message shows it: to d decimals, with no zeros after. @param {number} x @param {number} [d] */
export const fmt = (x, d = 2) => String(+x.toFixed(d));
/** The involute function, tan a - a. @param {number} a radians @returns {number} */
export const involute = (a) => Math.tan(a) - a;

/**
 * The parameters every gear shares, checked and with their defaults (DEFAULTS, from core.mjs, passed in so this file
 * leans on nothing).
 * @param {string} what @param {any} p @param {Record<string, { value: number }>} defaults
 */
export function common(what, p, defaults) {
  const D = (/** @type {string} */ k) => defaults[k].value;
  if (!p || typeof p !== 'object')
    throw new Error(`${what}: give the gear's parameters as an object ({ module, teeth, … }), not ${shown(p)}`);
  const module = size(what, 'module', p.module);
  const pressureAngle = between(what, 'pressureAngle', p.pressureAngle ?? D('pressureAngle'), 10, 35, '°');
  const shift = between(what, 'shift', p.shift ?? 0, -1, 1.5, ' (times the module)');
  const backlash = atLeast0(what, 'backlash', p.backlash ?? D('backlash'));
  const addendum = between(what, 'addendum', p.addendum ?? D('addendum'), 0.5, 1.5, ' (times the module)');
  const dedendum = between(
    what,
    'dedendum',
    p.dedendum ?? D('dedendum'),
    addendum,
    2,
    ' (times the module, at least the addendum)',
  );
  const rootFillet = between(what, 'rootFillet', p.rootFillet ?? D('rootFillet'), 0, 0.6, ' (times the module)');
  const tipRound = between(what, 'tipRound', p.tipRound ?? D('tipRound'), 0, 0.4, ' (times the module)');
  // Helical teeth: the spur profile turned along the width by the helix angle (the module and pressure angle are the
  // transverse ones, in the gear's own plane, so a helical gear's centre distance is a spur gear's)
  const helix = between(what, 'helix', p.helix ?? 0, 0, 45, '°');
  if (p.hand != null && p.hand !== 'right' && p.hand !== 'left')
    throw new Error(`${what}: hand is "right" or "left" (got ${shown(p.hand)})`);
  if (p.herringbone != null && typeof p.herringbone !== 'boolean')
    throw new Error(`${what}: herringbone is true or false (got ${shown(p.herringbone)})`);
  if (p.herringbone && !helix) throw new Error(`${what}: a herringbone needs a helix angle (say helix: 30)`);
  return {
    module,
    pressureAngle,
    shift,
    backlash,
    addendum,
    dedendum,
    rootFillet,
    tipRound,
    helix,
    hand: p.hand ?? 'right',
    herringbone: !!p.herringbone,
  };
}
