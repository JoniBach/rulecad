// gait. Input: { legs, pattern, stride, lift, height, period, mass, com? } for @rulecad/robots' gait, each leg as
// { name, at, upper, lower } for leg(). Findings: gait's own (gait.stable, gait.clearance, gait.torque, gait.reach);
// a refusal of the options is a fail with its code (gait.steps, gait.phase, gait.friction and so on).
import { leg, gait } from '@rulecad/robots';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ legs, ...o }) => {
  try {
    const r = gait({ ...o, legs: legs.map(({ name, ...l }) => leg(name, l)) });
    return r.findings.map(({ level, code, text }) => ({ level, code, text }));
  } catch (e) {
    if (!e?.code) throw e;
    return [{ level: 'fail', code: e.code, text: e.message }];
  }
};
