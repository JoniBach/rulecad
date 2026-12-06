// rod-spans. Input: { rods: { span, load, fixity? } } for rodSag() of the default rod guide on a 2020-misumi-hfs5 (two
// rod-8, load in N across both), or { screw: { length, thrust?, rpm?, fixity? } } for screwBuckling() (with thrust) or
// screwWhip() (with rpm) of the kit's t8-screw, of @rulecad/frames (#404). Findings: the function's own, rods.span,
// screw.buckling or screw.whip.
import { rodsLayout, rodSag, screwBuckling, screwWhip } from '@rulecad/frames';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ rods, screw }) => {
  const r = rods
    ? rodSag(rodsLayout('2020-misumi-hfs5'), rods.load, {
        span: rods.span,
        ...(rods.fixity ? { fixity: rods.fixity } : {}),
      })
    : screw.thrust != null
      ? screwBuckling('t8-screw', screw)
      : screwWhip('t8-screw', screw);
  return r.findings.map(({ level, code, text }) => ({ level, code, text }));
};
