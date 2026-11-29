// variables. Input: { object, sets, set } for resolve(). Findings: the error's own code (var.unknown, …) at fail if
// resolve() refuses, else var.resolved (pass, the values as text).
import { resolve } from '@rulecad/variables';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ object, sets = {}, set = {} }) => {
  try {
    const { values } = resolve(object, { sets, set });
    return [{ level: 'pass', code: 'var.resolved', text: JSON.stringify(values) }];
  } catch (e) {
    return [{ level: 'fail', code: e.code || 'var.error', text: e.message }];
  }
};
