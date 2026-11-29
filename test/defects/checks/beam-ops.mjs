// beam-ops. Input: { profile, length, ops } for beamModel() of @rulecad/frames. Findings: the beam's own beam.op
// findings (warn or fail), as beamModel gives them, else beam.ops.clean (pass).
import { beamModel } from '@rulecad/frames';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ profile, length, ops }) => {
  const found = beamModel(profile, { length, ops }).findings.filter((f) => f.code === 'beam.op' && f.level !== 'info');
  return found.length
    ? found
    : [{ level: 'pass', code: 'beam.ops.clean', text: 'no operation runs off the beam or into another' }];
};
