import jscad from '@jscad/modeling'
export function main (v) { return jscad.transforms.translate([0, 0, v.s / 2], jscad.primitives.cuboid({ size: [v.s, v.s, v.s] })) }
