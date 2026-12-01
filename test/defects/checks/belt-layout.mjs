// belt-layout. Input: { profile, beam, rail: { set, variant, from, length }, tension?, across?, cut? } for beltLayout()
// of @rulecad/frames, the layout's carriage the rail's own. Findings: the layout's own, with no push on the belt
// (#401): belt.tension (fail under the belt's least static tension, warn past its rated tension, else pass), belt.line
// (fail where the working run lies further off square than BELT_DEFAULTS.line) and belt.tensioner (fail where the cut
// length sets the tension with the idler's block past the room its slot leaves).
import { beltLayout, railModel } from '@rulecad/frames';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ profile, beam, rail, tension, across, cut }) => {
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
    ...(across != null ? { across } : {}),
    ...(cut != null ? { cut } : {}),
  });
  return L.findings.map(({ level, code, text }) => ({ level, code, text }));
};
