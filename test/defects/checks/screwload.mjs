// screwload. Input: { fixing, options } for screwLoad() of @rulecad/fixings. Findings: screwLoad()'s own for one
// screw under its share (screwLoad.margin, screwLoad.slip with pass, warn or fail).
import { screwLoad } from '@rulecad/fixings';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ fixing, options }) => screwLoad(fixing, options).findings;
