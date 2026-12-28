import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const m = v.motors.motorModel('nema17')
  return v.ops.subtract(cuboid({ size: [v.reach + 22, 42.3, v.thick], center: [(v.reach - 22) / 2, 0, v.thick / 2] }), v.motors.mount(m, { plate: v.thick }, v.ops))
}
