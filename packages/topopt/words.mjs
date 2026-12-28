import { refuse, said } from '@rulecad/fea';

// How topopt writes the values and figures its refusals and warnings give, shared by its modules.
// A value as a message gives it back: "none given" for a missing one
export const got = (v) => (v === undefined || v === null ? 'none given' : typeof v === 'string' ? `"${v}"` : String(v));

// A problem, spec or options given as something other than an object, refused by name with a code before any of it is
// read (so null is not met as JavaScript's own error); a list or other value is shown as it was given ([] as [])
export function anObject(what, v, field, wanted) {
  if (v === null || typeof v !== 'object' || Array.isArray(v))
    refuse('topopt.input', `${what}: give ${wanted} (got ${v == null ? got(v) : said(v)})`, { field, got: v });
  return v;
}

export const fmt = (n) => String(Number(n.toFixed(2)));
// (a travel to two significant figures: a mechanism that barely moves may move a hundredth of a millimetre)
export const fmtTravel = (n) => String(Number(n.toPrecision(2)));
/**
 * A force to three significant figures, as cad optimise prints it: a small part's may be a hundredth of a newton.
 * @param {number} n newtons @returns {string}
 */
export const fmtForce = (n) => String(Number(n.toPrecision(3)));
// To the hundredth, up or down: a size a refusal asks for, which must pass the check it failed once written to two places
export const up2 = (n) => Math.ceil(n * 100 - 1e-9) / 100,
  down2 = (n) => Math.floor(n * 100 + 1e-9) / 100;
