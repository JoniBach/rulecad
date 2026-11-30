// printed-bolt. Input: { bolt, options } for printedBoltModel() of @rulecad/fixings. Findings: printedBoltModel()'s
// own for one printed bolt (bolt.strength, bolt.load with pass, warn or fail, its thread's findings and bolt.mass).
import { printedBoltModel } from '@rulecad/fixings';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ bolt, options }) => printedBoltModel(bolt, options).findings;
