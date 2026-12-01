// cut-list. Input: { beams: [{ id, profile, length }] }, beams for cutList() of @rulecad/frames. Findings: the cut list's
// frame.cut failures, as cutList gives them, else frame.cut.packed (pass, text "packed into <n> bars").
import { beamModel, cutList } from '@rulecad/frames';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ beams }) => {
  const c = cutList(beams.map(({ id, profile, length }) => ({ id, beam: beamModel(profile, { length }) }))),
    found = c.findings.filter((f) => f.level === 'fail');
  return found.length
    ? found
    : [
        {
          level: 'pass',
          code: 'frame.cut.packed',
          text: `packed into ${c.totals.bars} bar${c.totals.bars === 1 ? '' : 's'}`,
        },
      ];
};
