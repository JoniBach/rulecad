import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const plate = cuboid({ size: [v.width, v.width, v.thick], center: [0, 0, v.thick / 2] })
  return { body: v.ops.subtract(plate, v.fixings.hole('M4', { depth: v.thick, at: [0, 0, v.thick] })) }
}
