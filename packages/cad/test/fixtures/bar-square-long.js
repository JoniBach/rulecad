import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.long, v.side, v.side], center: [v.long / 2, 0, 0] }) }
