import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.long, 20, 10], center: [0, 0, 5] }) }
