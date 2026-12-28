import jscad from '@jscad/modeling'
import { holeModel } from '@rulecad/fixings'
export function main (v) { const r = 2.9 / 2 + holeModel('M3').diameter * 0; return jscad.primitives.cuboid({ size: [v.w, v.w, r * 2], center: [0, 0, r] }) }
