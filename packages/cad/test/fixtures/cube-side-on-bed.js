import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.side, v.side, v.side], center: [0, 0, v.side / 2] }) }
