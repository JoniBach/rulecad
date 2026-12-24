import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.long, 10, 4], center: [v.long / 2, 0, 2] }) }
