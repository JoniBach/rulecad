// @rulecad/robots: kinematics, reach and toolpaths for serial chains. Plain data in, plain data out, no dependencies.
/**
 * A finding, in the kit's one shape (finding-type.mjs): its level and words, and for programs a code, the numbers
 * behind it and where it is.
 * @typedef {import('./finding-type.mjs').Finding} Finding
 */
/**
 * A finding's level: pass, info (a note, neither a pass nor a fault), warn or fail.
 * @typedef {import('./finding-type.mjs').Level} Level
 */
export {
  chain,
  planar2R,
  chainFromMotion,
  checkChain,
  fk,
  ik,
  jacobian,
  manipulability,
  singularityDistance,
  zeros,
  refusal,
  refuse, // refusal's old name, kept for one release (#490)
} from './kinematics.mjs';
export { reach, sheetFrame, sheetPoint, sheetCorners, PAPER } from './reach.mjs';
export { svgToStrokes } from './svg.mjs';
export { orderStrokes, planToolpath, stepBlocks, estimate, replay, gaitBlocks } from './toolpath.mjs';
export { leg, gait, PATTERNS, stabilityMargin, footLoads, legTorques } from './gait.mjs';
