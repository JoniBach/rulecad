import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
export function main (v) { return jscad.booleans.subtract(cuboid({ center: [v.l / 2, 0, v.t / 2], size: [v.l, v.w, v.t] }), cylinder({ center: [v.at, 0, v.t / 2], radius: v.hole, height: v.t * 2, segments: 32 })) }
