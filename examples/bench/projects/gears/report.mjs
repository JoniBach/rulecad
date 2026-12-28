// The strap tensioner's figures, worked out from the built parts' own values, so they can't drift from the design:
// the crank's force, the teeth's stress (Lewis and finite elements), the pawl's click, strain and buckling, its post's
// bending, and the grams cad check weighs. It prints the README's table rows as they are written there
// (packages/cad/test/bench-tensioner-report.test.mjs holds the README to them). Run from examples/bench:
//   node projects/gears/report.mjs
import { build, locate } from '@rulecad/cad/design'
import { peekRuleSet } from '@rulecad/cad/rules'
import { buildAssembly } from '@rulecad/cad/assembly'
import { checkAssembly } from '@rulecad/cad/check'
import { gearModel, strength, toothStress } from '@rulecad/gears'
import { ratchetModel, leafModel, flexureMaterial } from '@rulecad/flexures'

const values = async (name) => (await build(locate(`gears/tensioner-${name}`))).values
const crank = await values('crank'), mid = await values('mid'), out = await values('out'), pawl = await values('pawl')
const frame = await values('frame'), arm = await values('arm')
const pla = peekRuleSet('pla').rules
const E = pla.modulus.value, sigma = pla.strength.value
const { strainLimit } = flexureMaterial(peekRuleSet('pla')) // the strain a PLA flexure may see: its yield strain over 1.5

// The load it is sized for: a 100 N pull on the strap, wound on the spool's radius
const pull = 100, spoolTorque = pull * out.spool // N·mm at the spool
const efficiency = 0.95 // a stage: herringbone teeth, printed, greased (an estimate)
const first = mid.teeth / crank.teeth, second = out.teeth / mid.pinion, ratio = first * second
const crankForce = spoolTorque / ratio / efficiency ** 2 / arm.arm

// The teeth: the second stage's pinion carries the most for its size. The force between its teeth and the spool gear's
// is the spool's torque over the spool gear's pitch radius, so on the pinion it is that torque over the stage's ratio
const pinionTorque = spoolTorque / second
const pinion = { module: mid.module, teeth: mid.pinion, helix: mid.helix }
const lewis = strength(gearModel(pinion), { width: mid.width, torque: pinionTorque, material: { strength: sigma, name: 'PLA' } })
const fe = toothStress({ module: mid.module, teeth: mid.pinion }, { width: mid.width, torque: pinionTorque, material: { E, nu: pla.poisson?.value ?? 0.35, strength: sigma } })

// The pawl: a leaf from its post to the ratchet's teeth
const wheel = { teeth: out.ratchet_teeth, radius: out.ratchet_radius, height: out.ratchet_height }
const leaf = { length: pawl.length, thickness: pawl.thick, width: pawl.width }
const r = ratchetModel(wheel, leaf, { E })
const strain = leafModel(leaf, { E }).strain(out.ratchet_height)
// Holding, the pawl is pushed end-on by the ratchet's tooth at its tips' radius; free at the tip, it buckles (Euler,
// K = 2) about its thinner side
const held = spoolTorque / out.ratchet_radius
const I = (Math.max(leaf.thickness, leaf.width) * Math.min(leaf.thickness, leaf.width) ** 3) / 12
const buckle = (Math.PI ** 2 * E * I) / (2 * leaf.length) ** 2
// Its post: that push, at the pawl's middle, bends the post at its foot (on the frame's base); post_len along the
// pawl, post across it
const lever = frame.thick + frame.post_height - frame.base + pawl.width / 2
const postStress = (held * lever) / ((frame.post * frame.post_len ** 2) / 6)

// The grams: the assembly's own weighing, as cad check gives it
const s = await buildAssembly('gears/tensioner')
const mass = (await checkAssembly(s, { ref: 'gears/tensioner' })).findings.find((f) => f.code === 'mass.parts').values
const g = (id) => mass.parts[id].toFixed(1).replace(/\.0$/, '')

const f1 = (x) => x.toFixed(1).replace(/\.0$/, '')
const rows = [
  [`Force on the ${arm.arm} mm crank`, `${f1(crankForce)} N (${Math.round(efficiency * 100)}% a stage)`, 'the ratio'],
  [`Teeth, worst stage (the second's pinion, module ${mid.module}, ${f1(mid.width)} mm wide)`, `${f1(lewis.stress)} MPa by Lewis, ${f1(lewis.safety)}× under PLA's ${sigma} MPa; ${f1(fe.peak)} MPa by finite elements (${f1(sigma / fe.peak)}×)`, '`strength`, `toothStress`'],
  ["The pawl's click over each tooth", `${f1(r.lift)} N to lift it, ${f1(r.click)} N at the rim`, '`ratchetModel`'],
  ["The pawl's strain at a tooth's height", `${(strain * 100).toFixed(2)}%, under the ${(strainLimit * 100).toFixed(2)}% a PLA flexure may see`, '`ratchetModel`'],
  ['The pawl holding', `${f1(held)} N end-on; it buckles at ${Math.round(buckle)} N free-ended (${f1(buckle / held)}×)`, 'Euler'],
  ["The pawl's post", `${f1(postStress)} MPa at its foot under that ${f1(held)} N`, `bending, ${frame.post} × ${frame.post_len} mm`],
  ['Material', `${Math.round(mass.grams)} g of PLA: frame ${g('frame')}, spool shaft ${g('out')}, middle shaft ${g('mid')}, crank ${g('crank')} and arm ${g('arm')}, pawl ${g('pawl')}`, '`cad check gears/tensioner`'],
]
for (const row of rows) console.log(`| ${row.join(' | ')} |`)
