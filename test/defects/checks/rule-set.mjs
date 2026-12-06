// rule-set. Input: a rule set, as rules/<name>.json holds it. Findings: checkRuleSet's against the kit's vocabulary
// (rules.order, rules.sense, rules.unit, rules.checked, … at fail), else rules.ok (pass).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkRuleSet } from '@rulecad/variables';

const vocabulary = JSON.parse(
  fs.readFileSync(fileURLToPath(import.meta.resolve('@rulecad/rules/vocabulary.json')), 'utf8'),
);

/** @param {any} set @returns {import('../checks.mjs').Finding[]} */
export const check = (set) => {
  const found = checkRuleSet(set, vocabulary);
  return found.length ? found : [{ level: 'pass', code: 'rules.ok', text: `${set?.name} passes` }];
};
