import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cuboid({ size: [v.tip_x, v.thick, v.thick] }) }
