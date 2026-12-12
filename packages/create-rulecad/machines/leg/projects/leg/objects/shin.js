// A tapered bar from the knee's boss to a round foot, flat on the bed. The foot's rim has a V groove for the pad's ridge.
// The four screws into the knee's output are v.fixings': M3 clearance holes with their cap heads' counterbores, each
// with a breakaway plug.
import jscad from '@jscad/modeling'
const { cylinder, circle, polygon } = jscad.primitives
const { translate } = jscad.transforms
const { extrudeLinear, extrudeRotate } = jscad.extrusions
const { hull } = jscad.hulls

export function main (v) {
  const screw = v.fixings.holeModel('M3').diameter, cb = v.fixings.counterboreModel('M3 cap'), head = cb.diameter, headDepth = cb.depth + v.sink
  const dot = (r, x) => translate([x, 0], circle({ radius: r, segments: v.segments }))
  const bar = extrudeLinear({ height: v.bar }, hull(dot(v.wide / 2, 0), dot(v.toe / 2, v.long)))
  const boss = cylinder({ radius: v.boss_d / 2, height: v.boss, center: [0, 0, v.boss / 2], segments: v.segments * 2 })
  const r = v.foot_r, mid = v.foot_w / 2, g = v.groove
  const foot = translate([v.long, 0, 0], extrudeRotate({ segments: v.segments }, polygon({ points: [[0, 0], [r, 0], [r, mid - g], [r - g, mid], [r, mid + g], [r, v.foot_w], [0, v.foot_w]] })))
  const bolts = Array.from({ length: v.bolts }, (_, k) => cylinder({ radius: screw / 2, height: v.boss + 1, center: [v.bolt * Math.cos(k * v.quarter), v.bolt * Math.sin(k * v.quarter), v.boss / 2], segments: v.segments }))
  const heads = Array.from({ length: v.bolts }, (_, k) => cylinder({ radius: head / 2, height: headDepth + 1, center: [v.bolt * Math.cos(k * v.quarter), v.bolt * Math.sin(k * v.quarter), (headDepth - 1) / 2], segments: v.segments }))
  // a ring groove in the bar's face where it turns over the clips' screw heads, so the knee bends through every post
  const ring = (radius) => cylinder({ radius, height: v.relief + 1, center: [0, 0, v.bar - v.relief + (v.relief + 1) / 2], segments: v.segments * 2 })
  const relief = v.ops.subtract(ring(v.clip_r + v.relief_w / 2), ring(v.clip_r - v.relief_w / 2))
  // Printed bar down, each head's seat is a flat roof over its counterbore, square to the screw so the head bears on
  // it all round: a breakaway plug under each holds that roof up while it prints, a support gap below it, and stands
  // clear of the counterbore's wall by what the first layer needs to print apart. Snap them out after printing.
  const plugs = Array.from({ length: v.bolts }, (_, k) => cylinder({ radius: head / 2 - v.plug_clear, height: headDepth - v.support_gap, center: [v.bolt * Math.cos(k * v.quarter), v.bolt * Math.sin(k * v.quarter), (headDepth - v.support_gap) / 2], segments: v.segments }))
  return { body: v.ops.subtract(v.ops.union(bar, boss, foot), bolts, heads, relief), plug: v.ops.union(...plugs) }
}
