// keyboard-layout. Input: { layout } for keys(). Findings: layout.refused (fail) if keys() refuses the layout, else
// layout.keys (pass, each key's place as text).
import { keys } from '@rulecad/keyboard-layout';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ layout }) => {
  try {
    const k = keys(layout);
    return [{ level: 'pass', code: 'layout.keys', text: k.map((x) => `${x.label} at ${x.x}`).join(', ') }];
  } catch (e) {
    return [{ level: 'fail', code: 'layout.refused', text: e.message }];
  }
};
