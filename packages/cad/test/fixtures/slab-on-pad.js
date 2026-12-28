// A slab over a pad as wide as itself, `gap` apart: a breakaway support under it when the pad's role says so.
import jscad from '@jscad/modeling'

const { cuboid } = jscad.primitives

export function main (v) {
  const block = (from, tall) => cuboid({ size: [v.wide, v.wide, tall], center: [0, 0, from + tall / 2] })
  return { slab: block(v.high, v.thick), pad: block(0, v.high - v.gap) }
}
