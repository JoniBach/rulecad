// A part of the planetary gearbox at every joint of the arm and the leg, the same file in both; the gearbox's stack and
// motor are rules/gearbox.json's. rulecad's repository keeps it once, in examples/bench/gearbox/, and copies it into each.
// A planet in two steps, in one piece, printed with the wider step on the bed.
// The top step's teeth reach past the root of the wider step's below them, so where they pass over its tooth gaps they
// would hang in the air: a cone at 45 degrees, up from that root, trims their undersides so they lean in and print.
import jscad from '@jscad/modeling'
const { cylinderElliptic } = jscad.primitives
const { translate } = jscad.transforms

export function main (v) {
  const high = v.gears.spur({ module: v.module, teeth: v.high, width: v.width })
  const low = translate([0, 0, v.width], v.gears.spur({ module: v.module, teeth: v.low, width: v.width, chamfer: 0 }))
  const root = v.gears.gearModel({ module: v.module, teeth: v.high }).root / 2
  const lean = cylinderElliptic({ startRadius: [root, root], endRadius: [root + v.width, root + v.width], height: v.width, center: [0, 0, v.width + v.width / 2], segments: v.segments })
  return v.ops.union(high, v.ops.intersect(low, lean))
}
