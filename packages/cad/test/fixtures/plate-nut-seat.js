import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
// A plate with a screw's hole through its middle, open round the nut up to z = seat (none where seat is 0), the nut's
// face there; proud: a pad under one side of the nut stands this far below that face, into the nut
export function main (v) {
  const hole = cylinder({ radius: v.hole / 2, height: v.t + 2, center: [0, 0, v.t / 2], segments: 48 })
  const room = v.seat > 0 ? [cylinder({ radius: 9, height: v.seat + 1, center: [0, 0, (v.seat - 1) / 2], segments: 48 })] : []
  const plate = v.ops.subtract(cuboid({ size: [v.w, v.d, v.t], center: [0, 0, v.t / 2] }), hole, ...room)
  if (!v.proud) return plate
  return v.ops.union(plate, cuboid({ size: [2, 6, 1 + v.proud], center: [4.7, 0, v.seat + (1 - v.proud) / 2] }))
}
