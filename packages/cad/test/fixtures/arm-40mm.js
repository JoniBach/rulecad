import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.long, 40, 40], center: [v.long / 2 + 12, 0, 60] }) }
