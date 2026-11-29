// printcheck. Input: { triangles, printer, options }. Findings: check()'s own, as they are (print.ledge, print.closed,
// … with pass, warn or fail).
import { check as printcheck } from '@rulecad/printcheck';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ triangles, printer, options }) => printcheck(triangles, printer, options);
