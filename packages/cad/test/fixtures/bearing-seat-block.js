import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
const bearing = { bore: 8, outer_diameter: 22, width: 7 }
export function main (v) {
  const seat = v.shapes.bearingSeat(bearing, { fit: v.off ? -0.05 + v.off : 'press', printer: v.x1c, at: [0, 0, v.tall], into: '-z', relief: 2, through: true })
  return v.ops.subtract(cuboid({ size: [34, 34, v.tall], center: [0, 0, v.tall / 2] }), seat)
}
