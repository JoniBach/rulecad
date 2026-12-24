import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [20, 8, v.thick], center: [0, -9, v.thick / 2] }) }
