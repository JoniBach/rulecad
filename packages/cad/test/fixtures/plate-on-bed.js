import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.long, v.deep, v.thick], center: [v.long / 2, 0, v.thick / 2] }) }
