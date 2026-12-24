import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [100, v.side, v.side], center: [50, 0, 0] }) }
