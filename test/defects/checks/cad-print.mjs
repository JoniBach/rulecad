// cad-print. Input: { triangles, printer, options }, as printcheck's. Findings: printcheck's, as cad check gives them
// (packages/cad/lib/check.mjs openFails): a surface with holes in it fails there (print.closed, fail), where
// printcheck itself only warns (issue #526).
import { check as printcheck } from '@rulecad/printcheck';
import { openFails } from '../../../packages/cad/lib/check.mjs';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ triangles, printer, options }) => printcheck(triangles, printer, options).map(openFails);
