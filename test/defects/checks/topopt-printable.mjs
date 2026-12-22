// topopt-printable. Input: { size: { nx, ny, nz? }, solid: [[i, j, k?], …], up }, the solid cells of a result and its
// build direction. Findings: @rulecad/topopt's printableDensities() on it: topopt.unheld (fail, text "<n> cells emptied") where
// it empties cells nothing holds up within 45°, else topopt.held (pass).
import { printableDensities } from '@rulecad/topopt';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ size, solid, up }) => {
  const { nx, ny, nz = 1 } = size,
    d = new Float64Array(nx * ny * nz);
  for (const [i, j, k = 0] of solid) d[(k * ny + j) * nx + i] = 1;
  const { emptied } = printableDensities(size, d, { up });
  return [
    emptied
      ? { level: 'fail', code: 'topopt.unheld', text: `${emptied} cells emptied` }
      : { level: 'pass', code: 'topopt.held', text: 'every cell held up' },
  ];
};
