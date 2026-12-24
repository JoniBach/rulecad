import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.x, v.y, v.z], center: [v.x / 2, 0, v.z / 2] }) }
