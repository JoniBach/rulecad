// gasket-strip. Input: { gap, length, ... }, a printed gasket strip of @rulecad/frames as gasketStripModel takes it
// (squeeze, material, printer). Findings: the strip's own: fitting.size, fitting.margin (its plastic's strain limit over
// its walls' strain at the squeeze: fail under 1, warn short of the margin asked, else pass), fitting.printable and
// fitting.mass.
import { gasketStripModel } from '@rulecad/frames';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = (input) => gasketStripModel(input).findings;
