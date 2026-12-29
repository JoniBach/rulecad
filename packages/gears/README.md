# @rulecad/gears

Gears for printed parts. An involute spur gear, a rack or a ring gear is drawn from three numbers (its module, its
teeth and its pressure angle) and the printer, with everything else following from them by rule. Each comes with its
numbers (pitch, base, tip and root diameters, tooth thickness), how a pair meshes (centre distance, ratio, contact
ratio, and the phase that puts a tooth in a gap) and how it prints. It needs JSCAD, and `@rulecad/fea` for a tooth's
stress by finite elements (`toothStress`). Part of [rulecad](https://github.com/JoniBach/rulecad).

```js
import { gearModel, rackModel, spur, mesh, phase, printable } from '@rulecad/gears';

const pinion = gearModel({ module: 1, teeth: 18 });   // mm; 20° pressure angle unless you say
const wheel = gearModel({ module: 1, teeth: 42 });
const m = mesh(pinion, wheel, { centre: 30 });          // the axes you plan, checked
console.log(m.centre, m.ratio.toFixed(4), m.contact.toFixed(2), m.backlash);
console.log(m.findings.map((f) => `${f.level} ${f.code}`).join(', '));
console.log(phase(pinion, wheel, 0).toFixed(3));        // turn the wheel this far (degrees) to put a tooth in a gap
console.log(pinion.pitch, pinion.base.toFixed(3), pinion.tip, pinion.root);
console.log(printable(gearModel({ module: 1, teeth: 18, width: 6 }), { line: 0.42, layer: 0.2, nozzle: 0.4 }).map((f) => `${f.level}: ${f.text}`).join('\n'));
console.log(mesh(pinion, rackModel({ module: 1, teeth: 30 })).text);

const solid = spur({ module: 1, teeth: 18, width: 6, bore: 5 }); // a JSCAD solid, its face on the bed
```

```text
30 -0.4286 1.63 0.15
pass mesh.contact, pass mesh.tipClearance, pass mesh.centre
4.286
18 16.914 20 15.5
pass: module 1: 3.6 lines across a tooth at its pitch circle
pass: a tooth is 1.66 mm across at its root, 3.9 lines
56.55 mm of rack a turn (0.1571 mm a degree)
```

So the wheel turns 0.4286 times for each turn of the pinion, the other way; 1.63 pairs of teeth share the load on
average; the axes 30 mm apart leave the 0.15 mm of play the teeth were drawn with.

![Eighteen teeth on thirty, and the mesh close up: pitch circles, base circles, the line of action and the path of contact](https://raw.githubusercontent.com/JoniBach/rulecad/main/packages/gears/pair.svg)

The picture is `diagram()` from `@rulecad/gears/diagram`: the pair in phase, and the mesh close up with the geometry
its numbers come from.

## The gears

| | What it is | Call |
|---|---|---|
| Spur gear | Teeth on the outside, straight across. Prints flat on the bed with no supports, its teeth in the layers. | `spur({ module, teeth, width, bore?, flat? })` |
| Rack | A gear of infinite radius: straight teeth on a bar, for a slide driven by a pinion. | `rack({ module, teeth, width, height? })` |
| Ring gear | Teeth on the inside of a ring, for a pinion turning within it (planetary gearboxes). Turns the same way as its pinion. | `internal({ module, teeth, width, rim? })` |
| Helical gear | A spur gear's teeth turned along the width by the helix angle: smoother and quieter, more teeth in mesh, but it pushes along its axis. | `helical({ module, teeth, width, helix, hand? })` |
| Herringbone | Helical one way to the middle and back: no push along the axis, it stays on its shaft and centres itself. Prints with no supports. | `herringbone({ module, teeth, width, helix? })` (30° by default) |

Each has a model with its numbers (`gearModel`, `rackModel`, `internalModel`) and an outline in 2D (`spurProfile`,
`rackProfile`, `internalProfile`: loops of `[x, y]` points). A spur gear's first tooth is on +x, its axis along z. A
rack lies along x, its pitch line on y = 0, its teeth up +y, its first space centred at x = 0.

What every gear takes:

| Parameter | Default | What it does |
|---|---|---|
| `module` | (required) | The size of a tooth, in mm: the pitch diameter over the number of teeth. Gears that mesh share it. |
| `teeth` | (required) | A whole number: 6 or more for a spur gear (17 or more at 20° without a shift), 12 or more for a ring. |
| `pressureAngle` | 20° | The angle the flanks push at. Gears that mesh share it. |
| `shift` | 0 | Profile shift, times the module: moves the teeth outwards, so a pinion of few teeth isn't undercut. |
| `backlash` | 0.15 mm | Play between mating teeth; each gear is drawn with half of it off its teeth. |
| `width` | (required for a solid) | Up z. A whole number of layers prints as drawn. |
| `chamfer` | 0.3 mm, at most a quarter module | Round the bed face, so the first layer's squish doesn't widen the teeth there. `[bed, top]` for both faces. On helical teeth the bed chamfer is drawn untwisted, so it leans 45°, as on a spur gear. |
| `bore`, `flat` | none | A hole for a shaft, and the depth of a flat across it (a D shaft). |
| `helix`, `hand`, `herringbone` | 0°, right, no | Helical teeth: the angle (up to 45°), which way they turn (`"right"` turns anticlockwise up z), and whether they turn back at the middle. Racks and rings take them too. `module` and `pressureAngle` stay the transverse ones, so the centre distance is a spur gear's. |
| `tolerance` | 0.01 mm | How far a solid's flat faces may stray from the true teeth (0.001 to 0.1 mm). Each part of a tooth gets as few points as keep within it, so a big gear is no heavier than it needs to be; a helical gear shares it between its outline and its twist. Racks, a ring's rim and a worm's thread keep to it too (`worm()` takes a `tolerance` as well). Finer than a printer holds, so the printed teeth are the same. The 2D outlines are drawn finer still unless given one. |

## How a pair meshes

`mesh(a, b, { centre })` takes two models: two outer gears, a pinion and a ring, or a pinion and a rack. It gives:

- **`centre`**: how far apart the axes must be (for a rack, the pinion's axis above the rack's pitch line). Shifted
  gears move apart by their working pressure angle.
- **`ratio`**: turns of b for each turn of a, negative when they turn opposite ways. For a rack, mm of travel a turn.
- **`contact`**: the contact ratio, how many pairs of teeth share the load on average, where the axes are: at the
  `centre` you gave, or else at the one they need. Under 1 the drive jumps; under 1.2 it is rough. Apart from their
  place the gears roll at a new working pressure angle (cos α_w = (r_b1 ± r_b2) / a) and the teeth overlap less: 20
  teeth on 40 at module 1 share 1.63 pairs at their 30 mm, 1.17 at 30.5 mm and 0.74 at 31 mm, where the drive jumps.
  `pressureAngle` is the working angle at that centre too. A pair whose teeth don't reach across fails, whatever a
  helical's twist would add, and so do axes so close that the base circles overlap.
- **`clearance`**: the room under the tips, in mm, at that centre (0.25 module as drawn).
- **`backlash`**: the play, with the centre you gave.
- **`overlap`** and **`thrust`**: for helical gears, with `width` given, how much the twist adds to the contact ratio, and the push along the axis for each newton driven (none for a herringbone).
- **`findings`**: `mesh.contact` (each finding names the centre when you gave one off the gears' own), `mesh.centre`
  (axes closer than the gears need eat their backlash, 2 Δa tan α of it, and past it jam the teeth; too far apart,
  they knock), `mesh.tipClearance`, `mesh.module` and `mesh.pressure` (gears that can't mesh), `mesh.interference`
  (a pinion's tips fouling its ring's), `mesh.helix` (helical gears that cross: outer gears that mesh are of opposite
  hands; a pinion and its ring or rack, of the same hand).

**Tips of shifted gears.** Profile shift pushes a gear's tips out further than it pushes the pair apart, so two
shifted gears lose the room under their tips they were drawn with: 18 teeth on 18, both shifted a whole module, have
none, and the tips dig 0.165 mm into the roots. ISO 21771 and KHK shorten each tip by (x₁ + x₂ − y) modules, y being
how far the shift moved the centre. Each gear is drawn on its own, without its mate, so its tips are drawn full;
`mesh.tipClearance` fails a pair whose tips reach the mate's roots, warns under a tenth of a module of room, and says
the `addendum` that gives the room back (it is in the finding's `values.addendum`, the first gear's and the
second's, reckoned at the centre the gears need: tips that dig in only because the axes are set too close are told to
move the axes). For KHK's worked pair (module 3, 12 and 24 teeth shifted 0.6 and 0.36) that is 0.873 on both, which gives
the tips KHK lists, 44.84 and 79.40 mm.

**A pinion in a ring.** As each pinion tooth leaves the ring's space its tip swings out past the corner of the ring's
tooth. `mesh.interference` tests that by KHK's trochoid condition, which honours the shift and the centre, and
allows each flank a quarter of each gear's backlash: 20 teeth in a ring of 26 or 27 fail, 28 clear by the backlash
alone (a warn), 30 clear outright. It no longer goes by the number of teeth between them, which failed rings that
clear and passed shifted pinions that don't (12 shifted 0.3 in 24).

`phase(a, b, angle)` is the turn that puts a tooth of a in a space of b: b's angle is `ratio × a's angle + phase`,
with `angle` the direction from a's centre to b's. `rackPhase(pinion, at)` does the same for a rack.

## Planetary gearboxes

A sun in the middle, planets round it on a carrier, and a ring round them all. Hold one of the three and the other two
turn at a ratio set by the teeth alone. `planetary({ module, ratio, planets, held, input, output, size, tolerance })`
finds the teeth for a ratio that also put together, and takes the smallest gearbox among the ratios within `tolerance`
of the one asked (in percent, 1.5 by default: a difference no one can feel), or the nearest ratio when none is that
near (`tolerance: 0` asks for the nearest whatever its size):

- the ring is the sun and two planets across: R = S + 2P;
- the planets go in evenly spaced: S + R a whole number of times the number of planets;
- the planets' tips clear each other by a module, and the ring has at least 12 teeth more than a planet;
- the sun and planets have 17 teeth or more (`least`), so none is undercut; the rim fits `size` if given.

`best` holds the teeth (ring held, sun in, carrier out, 5:1: a sun of 17, three planets of 25, a ring of 67, 4.94:1
and 75.5 mm across, where the exact 18/27/72 is 80.5 mm), each
planet's place round the carrier and the turn that puts it in phase with the sun, and the ring's turn. `others` holds
the next choices, the nearest ratio first when the best is not it, so you see what an exact ratio costs in size.
`planetary.ratio` says how far the ratio is from the one asked, and the rim across (a pass within the tolerance, a fail
past 5%); when no set comes within the tolerance it says why, where fewer planets or a bigger rim would reach it.
Four planets can't make 7:1 with the sun in and the ring held, for example: their tips touch past about 6.8:1, and
three give 7.06:1. `planetaryRatio({ sun, ring }, { held, input, output })` is the ratio of any teeth, any way round;
it refuses a member that is not the sun, the carrier or the ring, or the same one twice.

## Compound planetaries

`compoundPlanetary({ module, ratio, planets, size, tolerance })` finds teeth for two rings a few teeth apart: one
held, the other the output, each meshing its own step of a stepped planet, so a ratio of 30 to 200 fits in one stage. The ratio is
Willis's twice over, `(S + R1) / S / (1 − R1 P2 / (P1 R2))` (`compoundRatio`, which refuses rings that turn
together, R1 / P1 = R2 / P2). As with `planetary`, the smallest gearbox within the tolerance is taken: 44:1 printed in
place is 18/21/18/60/57, 44.33:1 and 68.6 mm across, where the exact 44:1 (63/33/30/129/126, in `others`) is 138 mm. The planets' steps differ by what the
rings do, so one centre distance serves both, and every tooth count is a multiple of the planets, so identical planets
go in evenly and in phase. The rings are set from the first planet; each other planet takes the first tooth of its
first step (on the sun and the held ring) that also puts its second step in a space of the output ring, and a
`compound.phase` finding fails where none does. (Profile shift can't do this job alone: moving one ring by three teeth on one set of planets
needs a shift near two modules at the sizes that print, far past what a tooth takes.) It finds the efficiency too,
`compoundEfficiency`, an estimate: the rings pass power relative to the carrier many times the output's, so a high ratio is
well under 50%, and can't be driven backwards.

`best.play` is how far the output ring turns with the sun and the held ring still, the three meshes' backlash taken
up all one way (`compoundPlay`): with planets of pitch radii r1 on the sun and the held ring and r2 on the output
ring, and no carrier, the output ring travels j_sun |1 − r2/r1| / 2 + j_ring (1 + r2/r1) / 2 + j_ring2 at its pitch
circle. Chapter 11's 38:1 at the 0.15 mm backlash: 0.325 mm, 0.65°. That is play only: the teeth bending under a load
add to it.

### Printed in place

`compoundPlanetary({ module, ratio, planets, printInPlace: true, gap, helix })` draws the gearbox to come off the bed
in one piece, nothing to put together but the motor:

- **Every gap is the print gap** (`gap`, mm each side; default `DEFAULTS.printGap`, 0.3 mm, the X1C's `print_gap`, an
  estimate). The backlash is the one that leaves that gap normal to every flank, 2 gap / (cos α cos β_b), β_b being
  the base helix angle (0.726 mm at 0.3 mm, 20° and 30°); the dedendum leaves it under every tip (1.3 modules at
  module 1, where ISO 53's 1.25 leaves 0.25 mm). A backlash given as well is refused: it comes from the gap.
- **Herringbone teeth** (`helix`, default 30°): the sun of one hand, the planets and rings of the other, so the rings
  can't walk off the planets along the axis.
- **No carrier**: the two rings hold the planets.

The play grows with it: 18/21 planets on rings of 60 and 57 at 44:1 turn 1.45 mm (2.92°) at the output, about four
and a half times chapter 11's. The gaps between the printed parts, and whether each stands on the bed, are checked in
cad, on the object drawn with them (`"printInPlace": true`).

## Worms and bevel gears

A **worm** is a screw whose thread, cut along its axis, is the basic rack's tooth: `worm({ module, starts, diameter,
length, bore })` draws it along z. Its wheel is a helical gear at the worm's lead angle and of its hand,
`wormWheel(wormSpec, { teeth, width, bore })` (the usual printable wheel: not throated, so they touch at a point,
which printed teeth spread). `wormMesh(wormSpec, { teeth })` gives the centre distance, the ratio (`starts` teeth of the
wheel for each turn of the worm), whether it **locks** (the lead angle under the friction angle: the wheel can't turn
the worm back; `worm.locks`) and how **efficient** it is. A single start of module 1 on a 10 mm worm: a 5.71° lead,
it locks at μ 0.25, 27% efficient. Three starts on 8 mm: 20.6°, it doesn't. The friction (`friction`, 0 to 1) is
0.25 unless you give it, an estimate for printed PLA on PLA, so the lock finding says it rests on that and asks you to
hang the load on the printed pair before trusting it to hold.

A worm prints **standing on its end**, its axis up, as `worm()` draws it. The rack's own flank leans 70° from upright,
so where it faces down it would need supports. By default (`flanks: 'printed'`) that flank is laid back about its root
to 45° (`overhang`, in degrees from upright), as `@rulecad/fixings` lays back a printed thread's: material only comes
away, so the thread stays inside the rack's tooth and cannot foul its wheel, and its crest comes lower (0.59 of a
module over the pitch line, from one). The flank that faces up keeps the rack's pressure angle and drives: turn a
right-hand worm **clockwise, seen from its top end** (a left-hand one anticlockwise), and the wheel pushes the worm back
toward the end that was on the bed, where its thrust bearing goes. Turned the other way it drives on the laid-back
flank, which meets the wheel's teeth near their tips only: for light loads, such as letting a load down slowly.
`wormMesh` says the contact ratio on the flank that drives (`worm.flanks`: about 1.4 for a single start of module 1
on 30 teeth, 1.8 with the full flank; a warn under 1.2). `flanks: 'standard'` keeps the rack's flank on both sides,
for a worm printed with supports or bought. `printable(wormModel({ …, length }), printer)` names the pose (`gear.pose`)
and, where the flank facing down leans past the printer's overhang, warns with the angle and the area under it.

A **bevel gear** carries a turn round a corner. `bevel({ module, teeth, mate, shaftAngle, width, bore })` draws a
straight bevel by Tredgold's construction: the tooth drawn on the back cone as a spur gear of z / cos δ teeth, wrapped
onto the back cone and seen from the apex onto the back end, every section nearer the apex that one scaled, so the
teeth run straight to the apex. The back end is on the bed and the apex up z. `bevelModel` gives the pitch cone angle
(tan δ = sin Σ / (z₂/z₁ + cos Σ)), the cone distance R, the virtual teeth, and refuses a face width over R / 3;
`bevelMesh` the ratio and the contact ratio of the back cones' equivalent spur gears. In an assembly, the two cones
must share their apex.

## The mesh, measured

`mesh()` reckons a pair from the formulas. `contact(a, b, { centre, steps })` measures it from the teeth as drawn,
with their fillets, rounds and backlash and the centre distance given. It turns the driver through one tooth in steps,
and at each step turns the driven gear each way until its outline meets the driver's:

- **backlash**: the turn between the two meetings, as play at the pitch circle (`mesh.backlash`, a warn when it falls
  under 0.02 mm);
- **transmission error**: how far the driven gear's forward meeting wanders across a tooth (`mesh.error`);
- **interference**: steps where the outlines already cross where the ratio puts them (`mesh.interference`);
- **lost contact**: steps where the driven gear turns half a tooth either way without meeting the driver, so the axes
  are too far apart for the teeth to drive (`mesh.contact`, a fail). The backlash is then left out, and `backlash` is
  `{ least: null, most: null }` if no step touched.

It tests every edge where the teeth can meet: inside both tip circles, which for outer gears is close round the pitch
point and for a pinion in a ring can be much of the way round.

`a` and `b` are the parameters the models take; `b.kind` is `'internal'` for a ring or `'rack'` for a rack, and left
out (or `'external'`) for an outer gear; any other kind is refused, as `diagram` refuses it. For 18
teeth on 30 at module 1 it measures 0.150 to 0.152 mm of play against the 0.15 mm drawn, and 1 µm of transmission
error; with the axes 0.2 mm apart, 0.30 mm (2 Δa tan α more). `cad check` measures every mesh in an assembly this way.

## How it prints

`printable(model, printer)` reads the gear against the printer (`{ line, layer, nozzle, wall_min, overhang }`,
as in `@rulecad/rules`; `overhang`, 45° by default, is the steepest lean from upright it lays with no support) and
returns findings, each `{ level, text, code, at }` with `at` on the first tooth. The width it counts in layers is the
model's own: give it to the model (`gearModel({ module, teeth, width })`; a worm's `length` to `wormModel`), as the
solid takes it. Every library in the kit that has a `printable` takes it this way, `printable(model, printer)` (#490).
The old form, `printable(model, printer, width)`, gives the same for one more release.

- `gear.module`: a module under twice the nozzle prints a tooth as a blob (module 0.8 at a 0.4 mm nozzle).
- `gear.root`: a tooth narrower at its root than the thinnest wall.
- `gear.tip`: tips narrower than a line print as one bead.
- `gear.layers`: a width that isn't a whole number of layers.
- `gear.helix`: helical teeth lean most at their tips, and the bed chamfer, drawn untwisted, leans 45°: past the
  printer's overhang either one sags, and the pass ("prints with no supports") is given only when both are within it.
  `gear.thrust` says the push along the axis.
- `gear.pose`, for a worm's model (its `width` is the worm's length): it prints standing on its end; a pass when the
  thread's flank facing down is within the overhang, which way to turn it to drive on the full flank, else a warn
  with the angle and the area that needs supports.

Spur gears, racks and rings all print flat, with no supports: the teeth are in the layers, where the filament is
strongest. Helical and herringbone teeth up to the overhang print the same way, and a worm standing on its end with
its laid-back flank. Every tooth has a round at its root (the commonest place a tooth cracks) and at its tip.

The defaults, each with its rule, are in `DEFAULTS`. The backlash, the chamfer, the tip round and the smallest module
are estimates until a printed sampler measures them.

## How much gets through

`stageEfficiency(kind)` is the share of the power a stage passes on: 0.95 per mesh for printed teeth (an estimate,
`DEFAULTS.efficiency`), so a planetary's two meshes pass 0.9. A worm's comes from its lead angle and friction
(`stageEfficiency('worm', { worm: wormModel(…) })`). Give your own figure with `{ efficiency }`.

## How strong it is

`strength(model, { width, material, torque?, safety?, speed? })` reads the teeth by the Lewis equation: the bending
stress at a tooth's root with the whole load at its tip, σ = F_t / (b m Y), Y the Lewis form factor for its teeth
(`lewisFactor(z)`). Given a torque (N·mm), it says the stress and how far under the material's strength
(`gear.strength`: a warn under the safety factor, 2 by default; a fail past the strength). Without one, it says the
torque the gear carries at the safety factor (`torque`, N·mm). Helical teeth are read in their normal section; a speed
(rpm) adds Barth's velocity factor, in its cast-profile form (Shigley's eq. 14-4a): the cautious one, for printed flanks.

Every torque in the kit's design libraries is in N·mm: a motor's N·m times 1000. `@rulecad/motors`' `performance`
gives both, `torque` in N·m and `torqueNmm`: hand the gears `torqueNmm`. A torque under half a N·mm, which shows as
0 N·m, is refused, saying the unit: a NEMA 17's 0.417 N·m handed in as it came once passed 1,560 times under PLA's
strength, where its 417.2 N·mm warns.

```js
import { strength, gearModel } from '@rulecad/gears';

const { findings } = strength(gearModel({ module: 1, teeth: 18 }), { width: 6, material: { strength: 35, name: 'PLA' }, torque: 500 });
console.log(findings[0].level, findings[0].text);
```

```text
warn at 500 N·mm (0.5 N·m) the teeth see 30 MPa at their roots (Lewis, Y 0.309): 1.2× under PLA's 35 MPa, under the 2× asked
```

It is a first number. A printed tooth is weaker than a moulded one where its layers and voids are, and stronger than
Lewis says where the root fillet and its neighbours share the load. Where it matters, print one and load it.

Where it matters, `toothStress(params, { width, torque, material: { E, nu, strength } })` (torque in N·mm; the material
as `{ E, nu }`, a rule set's `{ modulus, poisson }`, or the rule set from `@rulecad/rules` itself) analyses one tooth by
finite elements (`@rulecad/fea`, plane stress): the tooth and a slice of rim, the rim's cut edges held, the load at
the tip along the line of action. It gives the peak stress at the root of the loaded side, with the fillet as drawn,
and runs a grid a third coarser to say whether it has settled (`gear.fe.coarse` when it moved over 5%). For 18 teeth
it reads about 1.33× Lewis, and 1.25× for 40: the fillet's stress concentration, which Lewis leaves out (AGMA's
geometry factor for a tip-loaded 18-tooth pinion implies about 1.3).


## What isn't refused, and what is

A model or a solid refuses what isn't a gear, by name, before any maths: `gearModel: teeth is a whole number of 6 or
more (got 4.5)`. It refuses a gear whose teeth would be undercut, naming the shift that fixes it, and teeth that come to
a point.

For a program, every refusal carries a `code`, the `field` refused and the value it `got`. Branch on `code` and `field`,
never on the words, which may change between releases.

```js
import { gearModel } from '@rulecad/gears';

for (const teeth of [4.5, 8])
  try {
    gearModel({ module: 1, teeth });
  } catch (e) {
    console.log(e.code, e.field, e.got);
  }
```

```text
gears.input teeth 4.5
gears.fit shift 0
```

`gears.input` is one parameter given wrong. `gears.fit` is sound parameters that make no gear or pair together: here, 8
teeth with no profile shift. `gears.kind` is not a gear's model, or a gear of a kind the function does not take.
`gears.grid` is `toothStress` given too few cells. `codes`, from `@rulecad/gears/codes`, lists them with the findings'
codes.

## The formulas

| Quantity | Formula | Source |
|---|---|---|
| Pitch diameter | d = m z | ISO 21771 |
| Base circle | d_b = d cos α | ISO 21771 |
| Tip and root | d_a = d + 2m (h_a + x), d_f = d − 2m (h_f − x); h_a = 1, h_f = 1.25 | ISO 53 basic rack |
| Tooth thickness on the pitch circle | s = m (π/2 + 2x tan α), less half the backlash | ISO 21771 |
| Tooth half-angle at radius ρ | s / d + inv α − inv α_ρ, with cos α_ρ = d_b / 2ρ, inv φ = tan φ − φ | Dudley (1984), ch. 2 |
| Undercut | none when z sin²α / 2 ≥ h_a − x (17 teeth at 20°) | ISO 21771; KHK |
| Working pressure angle | inv α_w = inv α + 2 tan α (x₁ + x₂) / (z₁ + z₂) | ISO 21771 |
| Centre distance | a = m (z₁ + z₂) cos α / 2 cos α_w; a ring: z₂ − z₁ | ISO 21771 |
| Contact ratio | (√(r_a1² − r_b1²) + √(r_a2² − r_b2²) − a sin α_w) / (π m cos α), at the centre a used, cos α_w = (r_b1 + r_b2) / a | Dudley (1984); KHK |
| Rack contact | (√(r_a² − r_b²) − r sin α + (m h_a − (a − r)) / sin α) / (π m cos α), a the pinion's axis above the pitch line | KHK |
| Room under the tips | a − r_a1 − r_f2 (a ring: r_f2 − a − r_a1 and r_a2 − a − r_f1); shifted tips shortened by (x₁ + x₂ − y) m | ISO 21771; KHK |
| Root fillet | 0.38 m | ISO 53 profile A |
| Helical twist | the profile turns z tan β / r up the width | ISO 21771 (transverse module) |
| Overlap ratio | ε_β = b tan β / π m (each half of a herringbone on its own) | ISO 21771 |
| Thrust | F_a = F_t tan β | Dudley (1984) |
| Flank lean at the tip | tan β_a = tan β · r_a / r | ISO 21771 |
| Ring and pinion (trochoid interference) | θ₁ z₁/z₂ + inv α_w − inv α_a2 ≥ θ₂; θ₁ = acos((r_a2² − r_a1² − a²) / 2a r_a1) + inv α_a1 − inv α_w, θ₂ = acos((a² + r_a2² − r_a1²) / 2a r_a2) | KHK, internal gears |
| Planetary ratio | (ω_s − ω_c) / (ω_r − ω_c) = −R / S; ring held, sun in: 1 + R / S | Willis; Dudley (1984), ch. 3 |
| Planetary assembly | R = S + 2P; (S + R) / n whole; 2a sin(π / n) > d_a,planet | KHK, planetary gears |
| Compound play at the output | j_s \|1 − r2/r1\| / 2 + j_r1 (1 + r2/r1) / 2 + j_r2, over the output ring's pitch radius | The three contacts' slips along their pitch circles, planets free of a carrier (this package) |
| Backlash for a gap normal to the flanks | j_t = 2 g / (cos α_t cos β_b), tan β_b = tan β cos α_t | ISO/TR 10064-2:1996 (j_bn = j_wt cos α_wt cos β_b) |
| Tooth bending (Lewis) | σ = K_v F_t / (b m Y); helical: m cos β, z / cos³β teeth | Budynas and Nisbett, Shigley's Mechanical Engineering Design, 10th ed., §14-1 and Table 14-2 |
| Velocity factor (Barth, cast profile) | K_v = (3.05 + V) / 3.05, V in m/s: the cast-profile form, kept as the cautious one for printed teeth (a cut profile's is (6.1 + V) / 6.1) | Shigley, eq. 14-4a |
| Tooth by finite elements | plane stress, 32 cells a module, load F_t / cos α along the line of action at the tip | `@rulecad/fea`; AGMA 908-B89 for the geometry factor it is compared with |
| Worm lead angle | tan γ = s π m / (π d) | ISO 21771 (worms: ISO/TR 10828) |
| Worm locking and efficiency | locks when γ < atan μ; η = tan γ (cos α_n − μ tan γ) / (cos α_n tan γ + μ) | Dudley (1984), ch. 3; Shigley, §13-11 |
| Bevel pitch cone | tan δ₁ = sin Σ / (z₂/z₁ + cos Σ); R = r / sin δ; virtual teeth z / cos δ | Tredgold's approximation; Shigley, §13-12 |
| Bevel face width | at most R / 3 | AGMA 2005 |

## From TypeScript

The package's types come from its JSDoc, and `npm run types` compiles this example strictly, so every option above is
one TypeScript takes:

```ts
import { gearModel, mesh } from '@rulecad/gears';
import type { GearModel, MeshResult } from '@rulecad/gears';

const pinion: GearModel = gearModel({ module: 1, teeth: 18 });
const wheel: GearModel = gearModel({ module: 1, teeth: 42 });
const m: MeshResult = mesh(pinion, wheel, { centre: 30, width: 6 }); // the axes you plan, and the face width
const rough: boolean = m.contact < 1.2;
```

## Words used

| Word | Meaning |
|---|---|
| Module | Tooth size: pitch diameter over teeth, in mm. Module 1 is about a 3 mm tooth pitch. |
| Pitch circle | The circle that rolls without slipping on its mate's. |
| Base circle | The circle the involute flank unwinds from, smaller than the pitch circle by cos α. |
| Involute | The curve the end of a taut string traces as it unwinds from a circle. Two involute gears turn at a steady ratio even when their centres are a little off. |
| Pressure angle | The angle the teeth push along, from the tangent to the pitch circles. |
| Line of action | The line the teeth touch along: tangent to both base circles, through the pitch point. |
| Contact ratio | The path of contact over the base pitch: how many pairs of teeth share the load on average. |
| Profile shift | Moving the teeth outwards (or in) by a fraction of the module, without changing the module or the teeth. |
| Backlash | Play between mating teeth, so they don't bind as printed parts vary. |
| Helix angle | How far helical teeth lean from straight across, at the pitch circle. |
| Hand | Which way helical teeth turn. Two outer gears that mesh are of opposite hands. |
| Undercut | A pinion of few teeth having its flank cut away under the base circle, or its mate's tip fouling there. |
| Sun, planets, carrier, ring | A planetary gearbox's parts: the middle gear, the gears round it, what holds the planets' axles, and the ring gear round them all. |

## Sources

- ISO 53:1998, *Cylindrical gears for general and heavy engineering: standard basic rack tooth profile*.
- ISO 21771:2007, *Gears: cylindrical involute gears and gear pairs, concepts and geometry*.
- D. W. Dudley, *Handbook of Practical Gear Design*, McGraw-Hill, 1984.
- KHK, *Gear Technical Reference* (khkgears.net): undercut, profile shift, internal gears.
- R. G. Budynas and J. K. Nisbett, *Shigley's Mechanical Engineering Design*, 10th ed., McGraw-Hill, 2015: the Lewis equation and form factors.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
