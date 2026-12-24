import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.w, v.w, v.w], center: [120, 0, v.w / 2] }) }
