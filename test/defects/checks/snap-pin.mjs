// snap-pin. Input: { pin, options } for pinModel() of @rulecad/fixings. Findings: pinModel()'s own for one pin
// (pin.hole, pin.printable, pin.snap, pin.strain with pass or fail, pin.strength, pin.mass, and pin.length where a
// thickness is given).
import { pinModel } from '@rulecad/fixings';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ pin, options }) => pinModel(pin, options).findings;
