import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.foot, v.foot, v.pad], center: [0, 0, v.pad / 2] }) }
