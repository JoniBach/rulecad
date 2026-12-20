// A part of the planetary gearbox at every joint of the arm and the leg, the same file in both; the gearbox's stack and
// motor are rules/gearbox.json's. rulecad's repository keeps it once, in examples/bench/gearbox/, and copies it into each.
// A disc on the output's flange and a shaft up through the bearing, a hexagon at its top for the link it turns.
// The screws are v.fixings': four M3 countersunk screws down through the disc into the output's flange, each hole's
// countersink as wide as an ISO 10642 head so it sits flush, and an M3 pilot in the hexagon's top for the link's screw
// (the upper arm's or the thigh's).
import jscad from '@jscad/modeling'
const { cylinder } = jscad.primitives

export function main (v) {
  const pilotD = v.fixings.holeModel('M3', { kind: 'pilot' }).diameter
  const plate = cylinder({ radius: v.rim / 2, height: v.disc, center: [0, 0, v.disc / 2], segments: v.segments * 2 })
  const top = v.collar_top + v.width
  const shaft = cylinder({ radius: v.shaft / 2, height: top - 1, center: [0, 0, (top + 1) / 2], segments: v.segments * 2 })
  const collar = v.shapes.shaftShoulder(v.shaft, { shoulder: v.shoulder, height: v.collar_top - v.disc, at: [0, 0, v.collar_top] })
  const hex = cylinder({ radius: v.hex / 2 / v.cos30, height: v.hex_long, center: [0, 0, top + v.hex_long / 2], segments: v.hex_segments })
  const screws = Array.from({ length: v.bolts }, (_, k) => {
    const c = [v.bolt * Math.cos(k * v.quarter), v.bolt * Math.sin(k * v.quarter), v.disc]
    return v.fixings.countersink('M3', { length: v.disc + 1, at: c, into: '-z' })
  })
  const pilot = cylinder({ radius: pilotD / 2, height: v.pilot_depth, center: [0, 0, top + v.hex_long - v.pilot_depth / 2], segments: v.segments })
  return v.ops.subtract(v.ops.union(plate, shaft, collar, hex), screws, pilot)
}
