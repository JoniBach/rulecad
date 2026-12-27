// frame-tip-brief. Input: { feet, top, reactions, push, pushes } for frame.tip's reading of a push that lasts a moment
// (@rulecad/frames/check, packages/frames/check-tip.mjs; issue #646), a frame as its solve leaves it in one load case:
// feet, each name to its place [x, y, z] in mm, standing on a floor below (down is -z); top, the nodes the side push
// is shared among, each name to its place; reactions, what each foot gives the frame under its weight and the pushes
// on it, [Fx, Fy, Fz, Mx, My, Mz] in N and N·mm; push, the side push at the top in N (20 where not given); pushes,
// each push on the frame in that case, { joint, value (N), at: where it acts, [x, y, z] in mm, force: [x, y, z] in N,
// brief: true where it lasts a moment }. Findings: frame.tip as the check gives them: fail where the frame tips under
// the loads that last, warn where it tips only while a brief push acts, pass where it stands.
import { tipOf, tipCheck } from '../../../packages/frames/check-tip.mjs';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ feet, top = {}, reactions, push = 20, pushes = [] }) => {
  const brief = pushes
    .filter((p) => p.brief)
    .map((p) => ({
      on: { joint: { id: p.joint }, value: p.value, unit: 'N', note: null },
      load: { node: `push on ${p.joint}`, force: p.force, moment: [0, 0, 0] },
    }));
  const fm = {
    down: [0, 0, -1],
    nodes: { ...feet, ...top, ...Object.fromEntries(pushes.map((p) => [`push on ${p.joint}`, p.at])) },
    nodeAt: (b) => b.id,
    supports: Object.keys(feet).map((n) => ({ where: n, beam: { id: n }, z: 0 })),
    briefPushes: () => brief,
  };
  const rk = Object.keys(top).length ? { F: push, top: Object.keys(top), loadFrom: 'frame.rack.load' } : null;
  const ways = [
    { dir: [1, 0, 0], name: 'along x' },
    { dir: [0, 1, 0], name: 'along y' },
  ];
  const results = [{ case: { label: 'as drawn, joint loads +', held: brief.length === 0 }, spring: { reactions } }],
    out = [];
  tipCheck(tipOf(fm, results, rk, ways), rk, (level, text, card, extra = {}) =>
    out.push({ level, code: extra.code, text }),
  );
  return out;
};
