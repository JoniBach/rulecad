// belt-spans. Input: { profile, beam, rail: { set, variant, from, length }, tension?, force } for beltLayout() and
// beltSpans() of @rulecad/frames, the layout's carriage the rail's own. Findings: belt.tension, pass when both spans
// stay between the belt's least static and rated tension under the force at their worst along the travel, else fail;
// its text "spans <slack> to <tight> N with the carriage at <at> mm, span <a|b> <length> mm".
import { beltLayout, beltSpans, railModel } from '@rulecad/frames';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ profile, beam, rail, tension, force }) => {
  const m = railModel(rail.set, { length: rail.length, variant: rail.variant }),
    c = m.carriage,
    lane = m.lanes[0];
  const L = beltLayout(profile, {
    beam,
    rail: { from: rail.from, length: rail.length, width: m.rail.width, height: m.rail.height },
    carriage: {
      top: c.height,
      width: c.width,
      length: c.lengthMax,
      clearance: c.clearance,
      holes: c.holes,
      thread: c.thread,
      depth: c.depth,
      rest: lane.rest,
      travel: lane.travel,
    },
    ...(tension != null ? { tension } : {}),
  });
  const s = beltSpans(L, { force }),
    r2 = (x) => x.toFixed(2);
  return [
    {
      level: s.ok ? 'pass' : 'fail',
      code: 'belt.tension',
      text: `spans ${r2(s.slack)} to ${r2(s.tight)} N with the carriage at ${s.at} mm, span ${s.span} ${s.span === 'a' ? s.a : s.b} mm`,
    },
  ];
};
