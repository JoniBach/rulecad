// fitting-fe. Input: { length, thick, wide, force, strength, want }, a plain cantilever (mm, N, MPa) held over its end
// and pulled across its thickness at the other, read by fittingFE of @rulecad/frames as it reads a printed fitting
// (three cubes across its thickness, the first two thicknesses beside the hold left out). Findings: fitting.margin,
// pass where the strength over the peak stress is at least want, else fail; its text gives the margin.
import { fittingFE } from '@rulecad/frames';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ length: L, thick: t, wide: w, force, strength, want }) => {
  const fe = fittingFE({
    key: `defect-cantilever|${L}|${t}|${w}|${force}`,
    box: { lo: [0, 0, 0], hi: [L, t, w] },
    inside: ([x, y, z]) => x <= L && y <= t && z <= w,
    held: ([x]) => x <= 1e-6,
    loaded: ([x]) => x >= L - 1e-6,
    near: ([x]) => x < 2 * t,
    force: [0, -force, 0],
    thin: t,
    E: 3500,
    nu: 0.36,
  });
  const margin = strength / fe.stress;
  return [
    {
      level: margin >= want ? 'pass' : 'fail',
      code: 'fitting.margin',
      text: `${fe.stress} MPa, ${margin.toFixed(2)} times under ${strength} MPa`,
    },
  ];
};
