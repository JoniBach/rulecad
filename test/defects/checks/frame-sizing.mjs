// frame-sizing. Input: { model, options } for sizing() of @rulecad/fea/frame. Findings: its refusal's own code
// (fea.frame.material, …) at fail if it refuses, else sizing.met (pass) or sizing.not-met (fail), with each group's
// choice as the text.
import { sizing } from '@rulecad/fea/frame';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ model, options }) => {
  try {
    const r = sizing(model, options),
      text = r.groups.map((g) => `${g.name}: ${g.choice}`).join(', ');
    return [r.ok ? { level: 'pass', code: 'sizing.met', text } : { level: 'fail', code: 'sizing.not-met', text }];
  } catch (e) {
    return [{ level: 'fail', code: e.code || 'sizing.error', text: e.message }];
  }
};
