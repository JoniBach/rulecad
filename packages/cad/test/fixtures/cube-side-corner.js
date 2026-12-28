import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cuboid({ size: [v.side, v.side, v.side], center: [v.side / 2, v.side / 2, v.side / 2] }) }
