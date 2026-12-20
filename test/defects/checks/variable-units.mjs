// variable-units. Input: { object, sets, set } for resolve(). Findings: each problem with the variables' units that
// resolve() lists (a sum mixing units, a value that comes to another unit than it says) as units at warn, as cad check
// gives them; units.agree (pass) when it lists none. A refusal is the variables check's to show: var.error (fail).
import { resolve } from '@rulecad/variables';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ object, sets = {}, set = {} }) => {
  let units;
  try {
    ({ units } = resolve(object, { sets, set }));
  } catch (e) {
    return [{ level: 'fail', code: 'var.error', text: e.message }];
  }
  return units.length
    ? units.map((u) => ({ level: 'warn', code: 'units', text: `units: ${u.message}` }))
    : [{ level: 'pass', code: 'units.agree', text: 'every variable is in the unit it says' }];
};
