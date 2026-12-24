import jscad from '@jscad/modeling'
export const main = (v) => jscad.primitives.cuboid({ size: [v.s, v.s, v.s], center: [0, 0, v.s / 2] })
