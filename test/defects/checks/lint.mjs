// lint. Input: { source }, a design's code. Findings: lint.number (fail, text "line <n>: <number>") for each number
// the design should have named, else lint.clean (pass).
import { lint } from '@rulecad/variables';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ source }) => {
  const found = lint(source);
  return found.length
    ? found.map((n) => ({ level: 'fail', code: 'lint.number', text: `line ${n.line}: ${n.text}` }))
    : [{ level: 'pass', code: 'lint.clean', text: 'every measurement is a variable' }];
};
