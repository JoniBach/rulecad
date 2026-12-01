// seating. Input: { thread, options } for seating() of @rulecad/fixings. Findings: seating()'s own for one head on
// its seat (seating.pressure with pass, warn or fail, and seating.face, warn, where the thread's rule set gives no
// bearing face for that head).
import { seating } from '@rulecad/fixings';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ thread, options }) => seating(thread, options).findings;
