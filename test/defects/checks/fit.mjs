// fit. Input: { a, b, reach }, two solids as faces. Findings: fit.overlap (fail) where the two solids run into each
// other, else fit.clear (pass, text "gap <mm> mm").
import { closestAt } from '@rulecad/fit';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ a, b, reach = 2 }) => {
  const r = closestAt(a, b, reach);
  return [
    r.overlap
      ? { level: 'fail', code: 'fit.overlap', text: `the solids run into each other at ${JSON.stringify(r.at)}` }
      : { level: 'pass', code: 'fit.clear', text: `gap ${r.gap} mm` },
  ];
};
