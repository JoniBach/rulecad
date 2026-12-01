// mount-pose. Input: { motor, mount }, a motor (a @rulecad/motors model name) and mountModel's options ({ plate,
// counterbore?, recess?, pose? }). Findings: mountModel's own, among them mount.printable (the pose the mount is drawn
// to print in, and whether anything in it spans with nothing under it there).
import { motorModel, mountModel } from '@rulecad/motors';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ motor, mount }) => mountModel(motorModel(motor), mount).findings;
