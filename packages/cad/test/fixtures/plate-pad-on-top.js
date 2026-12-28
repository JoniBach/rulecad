import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
// A square plate with a pad 1.3 x 6 mm, off its middle, standing v.proud above its top face
export function main (v) {
  const plate = cuboid({ size: [v.w, v.w, v.t], center: [0, 0, v.t / 2] })
  return v.ops.union(plate, cuboid({ size: [1.3, 6, 1 + v.proud], center: [2, 3, v.t + (v.proud - 1) / 2] }))
}
