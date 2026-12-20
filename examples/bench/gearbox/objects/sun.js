// A part of the planetary gearbox at every joint of the arm and the leg, the same file in both; the gearbox's stack and
// motor are rules/gearbox.json's. rulecad's repository keeps it once, in examples/bench/gearbox/, and copies it into each.
// The sun with a hub above it, up through both stages, for grip on the shaft's flat.
// Printed gear down, the shaft's round goes in first and its flat higher up, so the bore's flat face would hang over
// the round below it as a ledge: a cone at 45 degrees eases the round into the flat instead, so it prints unsupported.
import jscad from '@jscad/modeling'
const { cylinder, cylinderElliptic } = jscad.primitives

export function main (v) {
  // the gearbox's stepper, named once for every joint: rules/gearbox.json's motor
  const motor = v.motors.motorModel(v.gearbox.motor)
  const gear = v.gears.spur({ module: v.module, teeth: v.teeth, width: v.width })
  const hub = cylinder({ radius: v.hub / 2, height: v.tall, center: [0, 0, v.tall / 2], segments: v.segments })
  const fit = { depth: v.tall, tip: v.tip }, bore = v.motors.bore(motor, fit, v.ops), b = v.motors.boreModel(motor, fit)
  if (!(b.flats && b.flatFrom > 0)) return v.ops.subtract(v.ops.union(gear, hub), bore)
  // from a little wider than the round, under where the flat starts, in at 45 degrees to the flat's own distance from the axis
  const r = b.diameter / 2, flat = b.flats === 2 ? b.across / 2 : b.across - r, under = v.ease
  const ease = cylinderElliptic({ startRadius: [r + under, r + under], endRadius: [flat, flat], height: r - flat + under, center: [0, 0, b.flatFrom - under + (r - flat + under) / 2], segments: v.segments })
  return v.ops.subtract(v.ops.union(gear, hub), bore, ease)
}
