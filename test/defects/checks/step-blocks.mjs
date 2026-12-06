// step-blocks. Input: { links, circle, sheet, tolerance, axes, speed?, accel? } for @rulecad/robots' stepBlocks: links,
// a planar 2R arm's two lengths in mm; circle, { cx, cy, r } in mm on the sheet; sheet, as planToolpath takes it;
// tolerance, the plan's, in mm; axes, as stepBlocks takes them. Findings: stepBlocks' own (steps.resolution,
// steps.maxRate, steps.rate and so on), then steps.blocks (pass, the check's own) once the blocks are made; a refusal
// of the axes is a fail with its code (steps.axes).
import { planar2R, svgToStrokes, orderStrokes, planToolpath, stepBlocks } from '@rulecad/robots';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ links, circle, sheet, tolerance, axes, speed = 40, accel = 300 }) => {
  const arm = planar2R(links[0], links[1]),
    svg = `<svg width="148mm" height="210mm" viewBox="0 0 148 210"><circle cx="${circle.cx}" cy="${circle.cy}" r="${circle.r}"/></svg>`,
    plan = planToolpath(arm, orderStrokes(svgToStrokes(svg)).strokes, { sheet, tolerance });
  try {
    const b = stepBlocks(plan, { axes, speed, accel });
    return [
      ...b.findings.map(({ level, code, text }) => ({ level, code, text })),
      { level: 'pass', code: 'steps.blocks', text: `${b.blocks.length} blocks` },
    ];
  } catch (e) {
    if (!e?.code) throw e;
    return [{ level: 'fail', code: e.code, text: e.message }];
  }
};
