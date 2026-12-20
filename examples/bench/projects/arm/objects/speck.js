// A part of the planetary gearbox at every joint of the arm and the leg, the same file in both; the gearbox's stack and
// motor are rules/gearbox.json's. rulecad's repository keeps it once, in examples/bench/gearbox/, and copies it into each.
// Nothing is printed here: the planets ride on the sun and the rings. A mark for the planets' joints to be on.
import jscad from '@jscad/modeling'
const { sphere } = jscad.primitives

export function main (v) { return sphere({ radius: v.r, center: [0, 0, v.far] }) }
