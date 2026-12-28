// frame-tip. Input: { feet, top, reactions, push, held } for @rulecad/cad's frame.tip (@rulecad/frames/check, packages/frames/check-tip.mjs), a frame as
// its solve leaves it: feet, each name to its place [x, y, z] in mm, standing on a floor below (down is -z); top, the
// nodes the side push is shared among, each name to its place; reactions, what each foot gives the frame under its
// weight, [Fx, Fy, Fz, Mx, My, Mz] in N and N·mm (a fixed foot's moment counts); push, the side push at the top in N;
// held, true where "frame": { "supports" } said the feet (bolted down). Findings: frame.tip as the check gives them,
// fail where it tips over (under its weight, or under the push along x or y), pass where it stands, info where held.
import { tipOf, tipCheck } from '../../../packages/frames/check-tip.mjs';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ feet, top = {}, reactions, push = 20, held = false }) => {
  const nodes = { ...feet, ...top },
    fm = {
      down: [0, 0, -1],
      nodes,
      nodeAt: (b) => b.id,
      supports: Object.keys(feet).map((n) => ({ where: n, beam: { id: n }, z: 0, ...(held ? { said: true } : {}) })),
    };
  const rk = Object.keys(top).length ? { F: push, top: Object.keys(top), loadFrom: 'frame.rack.load' } : null;
  const ways = [
    { dir: [1, 0, 0], name: 'along x' },
    { dir: [0, 1, 0], name: 'along y' },
  ];
  const tip = tipOf(fm, [{ case: { label: 'as drawn' }, spring: { reactions } }], rk, ways),
    out = [];
  tipCheck(tip, rk, (level, text, card, extra = {}) => out.push({ level, code: extra.code, text }));
  return out;
};
