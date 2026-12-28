import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const m = v.motors.motorModel('nema17')
  return v.ops.subtract(cuboid({ size: [60, 60, v.thick], center: [0, 0, v.thick / 2] }), v.motors.mount(m, { plate: v.thick, pose: 'outside' }, v.ops))
}
