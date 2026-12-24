import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return cuboid({ size: [v.side, v.side, v.tall], center: [0, 0, v.tall / 2] }) }
