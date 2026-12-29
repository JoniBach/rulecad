# @rulecad/flexures

Compliant mechanisms for printed parts: flexures that move by bending instead of turning on a pin. Each one is a
JSCAD shape and a model: its stiffness, the strain its material sees at a travel, and the travel a strain allows.
Needs JSCAD, [`@rulecad/fea`](https://github.com/JoniBach/rulecad/tree/main/packages/fea) for its finite-element checks, and
[`@rulecad/fixings`](https://github.com/JoniBach/rulecad/tree/main/packages/fixings), whose snap pins it passes on. Part of [rulecad](https://github.com/JoniBach/rulecad).

<!-- contents -->

**Contents**

- [The flexures](#the-flexures)
- [Printed flat](#printed-flat)
- [Bent for real: the elastica](#bent-for-real-the-elastica)
- [Out of the plane: the LET joint](#out-of-the-plane-the-let-joint)
- [Folding: sheets printed flat that fold up](#folding-sheets-printed-flat-that-fold-up)
- [Pinned where it must be: the constant-force mechanism](#pinned-where-it-must-be-the-constant-force-mechanism)
- [Gripper jaws: a servo opens, springs grip](#gripper-jaws-a-servo-opens-springs-grip)
  - [Against the arm's hand-built gripper](#against-the-arms-hand-built-gripper)
- [Linkages, amplifiers and things that click](#linkages-amplifiers-and-things-that-click)
  - [Three rests, a scale and a clutch](#three-rests-a-scale-and-a-clutch)
  - [Two more bistables, and gear teeth with no play](#two-more-bistables-and-gear-teeth-with-no-play)
- [Composing mechanisms](#composing-mechanisms)
  - [Displacement first](#displacement-first)
  - [Shaped beams: tapers and rounds](#shaped-beams-tapers-and-rounds)
- [Lamina mechanisms](#lamina-mechanisms)
  - [As it would behave: the physics](#as-it-would-behave-the-physics)
  - [Modules](#modules)
  - [More flexures](#more-flexures)
  - [Springs that turn, and hinges that bend further](#springs-that-turn-and-hinges-that-bend-further)
  - [Pivots that keep their axis, a joint that rolls, and a stage that turns](#pivots-that-keep-their-axis-a-joint-that-rolls-and-a-stage-that-turns)
  - [Shaped by the solver: curves](#shaped-by-the-solver-curves)
- [Joints that aren't flexures](#joints-that-arent-flexures)
- [Lattices: a block that springs](#lattices-a-block-that-springs)
- [Kirigami: rotating squares](#kirigami-rotating-squares)
- [Negative- and zero-stiffness cells](#negative--and-zero-stiffness-cells)
- [Developable mechanisms: a four-bar in a tube's wall](#developable-mechanisms-a-four-bar-in-a-tubes-wall)
- [What the models are good for](#what-the-models-are-good-for)
- [What the package exports](#what-the-package-exports)
- [Sources](#sources)
- [Stability](#stability)

<!-- /contents -->

```js
import { leaf, leafModel, parallelGuide, parallelGuideModel, serpentine, notchHinge, notchHingeModel, printable, flexureMaterial } from '@rulecad/flexures';
import plaRules from '@rulecad/rules/pla.json' with { type: 'json' };

const r = plaRules.rules;                                           // the kit's PLA: its modulus, strength and density, each with its source
const pla = flexureMaterial({ modulus: r.modulus.value, strength: r.strength.value, density: r.density.value, name: 'PLA' });
// { E: 2580, strainLimit: 0.009, ... }: MPa, and the strain it may see, its yield (35 / 2580, 1.36%) over 1.5
const spring = { length: 40, thickness: 1.26, width: 8 };          // mm: along x, bending along y, width up z
const m = leafModel(spring, pla);
m.stiffness;              // 0.16 N/mm
m.travel(pla.strainLimit); // 7.7 mm: how far before PLA's 0.90%
m.strain(5);              // 0.0059 at 5 mm
leaf(spring);             // the shape

printable({ ...spring, travel: 5, material: pla, model: m }, { line: 0.42, layer: 0.2, wall_min: 0.84 });
// [{ level: 'pass', text: '1.26 mm thick: 3 lines of 0.42 mm', code: 'flexure.lines' }, { level: 'pass', text: 'at 5 mm of travel the material sees 0.59% strain, within PLA limit of 0.9%', ... }]
```

Build the material with `flexureMaterial` from a rule set, as here, rather than by hand: a strain limit is a fraction
(0.009, not 0.9), and E is in MPa (2580, not 2.58). Every model that judges a strain refuses a material that gets
either wrong, by name. The limit is for a flexure bent and held: no fatigue over many cycles and no creep under a steady
load are modelled, so a part that flexes thousands of times, or stays loaded, wants a lower one or a test print.

A material straight from `@rulecad/rules` goes into any model as it is: a rule set's `{ modulus, poisson }`, or the
rule set itself, is read as `{ E, nu }` (`@rulecad/fea`'s `material()`), so `leafModel(spring, plaRules)` works. A
model that judges a strain still asks its `strainLimit`, which `flexureMaterial(plaRules)` gives.

Every torque the models take or give is in N·mm (newton millimetres), as in every design library of the kit: a data
sheet's or a motor's N·m times 1000 (an SG90's 0.1765 N·m stall torque is 176.5; `@rulecad/motors`' `performance`
gives `torqueNmm`). A torque under half a N·mm, which shows as 0 N·m, is refused (`flexure.torque`) as a figure in N·m
given by mistake.

Every model judges a strain the same way: it passes with the strain at half the limit or less (a margin of 2: a print is
often weaker than its data sheet), warns from there to the limit, and fails over it.

A size left out, misspelt or not a number is refused by name, where it would give NaN (which compares false with
every limit, so a check would pass it): `leafModel({ length: 40, thick: 1, width: 8 }, pla)` stops with "leafModel:
thickness is needed, a size in mm above 0 (got nothing)". So does a design that is not an object, a model given no
material, and geometry that cannot be (a contact leaf's stop at or past its tip, a notch hinge's neck as thick as its
two notches). A value shown in a message is shown as it is: NaN as "NaN, not a number", not null. `need(what, sizes,
material, required)` is that check, for a model of your own, and `said(value)` shows a value as the messages do. Both
come from `@rulecad/flexures/inputs`, with `printerOf` (`import { need, said } from '@rulecad/flexures/inputs'`);
`said` and `printerOf` are in the main entry too, `need` no longer is.

Every refusal in the package is thrown by `@rulecad/fea`'s one helper, `refuse`, as an `Error` that carries `code`
(`flexure.size` above; `flexure.count` for a count, `flexure.material`, `flexure.printer`, `lattice.angle`, ...),
`field` (the size at fault: `thickness`) and `got` (what was given there), so a program can tell refusals apart by
`e.code` and `e.field` rather than by their words, which may change.

## The flexures

|                                       | Shape                                                                                                                                                                                                                                         | Stiffness                                                                                                                                                                               | Strain at travel δ                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `leaf`                                | A cantilever: fixed at one end, pushed at the tip                                                                                                                                                                                             | E w t³ / 4L³                                                                                                                                                                            | 3tδ / 2L²                                                                              |
| `fixedGuided`                         | Fixed at one end, the other moved without turning                                                                                                                                                                                             | E w t³ / L³                                                                                                                                                                             | 3tδ / L²                                                                               |
| `parallelGuide`                       | Two fixed-guided leaves and a shuttle: a linear bearing with no parts                                                                                                                                                                         | 2 E w t³ / L³                                                                                                                                                                           | 3tδ / L²; the shuttle drops 3δ² / 5L                                                   |
| `serpentine`                          | n leaves end to end, zigzagging: a long spring in a short space                                                                                                                                                                               | E w t³ / nL³                                                                                                                                                                            | 3t(δ/n) / L²                                                                           |
| `notchHinge`                          | A thin neck between two round notches: a pivot with no play                                                                                                                                                                                   | 2 E w t^(5/2) / 9π√R, N·mm a radian                                                                                                                                                     | 4θ√(t/R) / 3π, times about 1.2 for the notch                                           |
| `bistable`                            | Two shallow arches clamped at both ends, joined in the middle: pushed, they snap over and stay (a switch, a latch)                                                                                                                            | 384 EI / L³ at the start of a push                                                                                                                                                      | 2π²ht / L² on the way over; bistable when h > 2.31t (Qiu, Lang and Slocum 2004)        |
| `livingHinge`                         | A thin strip between two blocks that folds                                                                                                                                                                                                    | EI / l, N·mm a radian                                                                                                                                                                   | tθ / 2l                                                                                |
| `compoundGuide`                       | Two parallel guides in series, one folded back inside the other: a linear bearing with no drop                                                                                                                                                | E w t³ / L³                                                                                                                                                                             | 3t(δ/2) / L²; no drop                                                                  |
| `letJoint`                            | A hinge cut into a flat sheet: torsion bars either side of a slot, turning about an axis in the sheet (Jacobsen et al. 2009)                                                                                                                  | 2 / (2/k_t + 1/k_b), N·mm a radian: half-bars GJ / L_t, end bridges EI / L_b                                                                                                            | the bars' shear (as von Mises) or the bridges' bending, whichever is more              |
| `letArray`                            | LET joints in series across a fold and in parallel along it: a hinge that folds further, or holds its line                                                                                                                                    | m k / n                                                                                                                                                                                 | one joint's at θ / n                                                                   |
| `constantForce`                       | A slider-crank with a leaf coupler (Howell): the slider's force stays within ±5% over about a quarter of the leaf's length                                                                                                                    | `force(stroke)`, `flat` {from, to, force}                                                                                                                                               | 0.85 × 2.65 t Θ / 2l, the leaf's pseudo-rigid-body angle Θ                             |
| `ellipticalHinge`                     | A notch hinge with half-ellipse notches, longer along the beam for less stress at an angle (Smith 2000)                                                                                                                                       | ∫ dx / EI(x) along the notch, N·mm a radian; the circle within a few % of `notchHinge`                                                                                                  | 1.2 × t K θ / 2 E I at the neck                                                        |
| `cartwheel`                           | Two leaves crossing at a hub inside a rim, joined where they cross: a pivot that prints flat                                                                                                                                                  | 16 EI / s × (1 + 3 r / s + 3 r² / s²), N·mm a radian, spokes s from a hub r                                                                                                             | 2tθ / s × (1 + 1.5 r / s)                                                              |
| `filletHinge`                         | A flat neck l long between notches with rounded corners: bends along the whole flat, so it turns far further than a notch as deep (Lobontiu 2003)                                                                                             | ∫ dx / EI(x) along the notch, N·mm a radian; EI / l with small rounds, the circular notch with no flat                                                                                  | the moment kθ at the neck, times about 1.2 for the corners (an estimate)               |
| `hyperbolicHinge`                     | Notches whose neck thickens as a hyperbola: bends close to its middle, so it keeps its axis; stiffer and shorter in angle than an elliptical notch of the same size                                                                           | ∫ dx / EI(x) along the notch                                                                                                                                                            | as `filletHinge`                                                                       |
| `spiralSpring`                        | A strip wound round a hub, its outer end in a boss, ends thickened to twice the strip: a torsion return that prints flat                                                                                                                      | about EI / L (Wahl 1963); worked out with the hub's centre held (Castigliano), within 1% of the beam solver                                                                             | the moment along the strip times t / 2EI; tθ / 2L when the hub floats                  |
| `pinnedLeaf`                          | A stiff link on two corner-filleted pivots: moves as a link on two pins, stiff along itself where a plain leaf buckles                                                                                                                        | the profile as a guided beam; near 2K / Lp² for pivots K = EI / l, Lp apart                                                                                                             | the profile's, at the pivots' necks                                                    |
| `xyStage`                             | Two parallel guides in series at right angles: a stage that moves along x and y                                                                                                                                                               | `xyStageModel`: 2 E w t³ / L³ each axis; 2 E w t / L along the leaves                                                                                                                   | a guide's 3tδ / L², the worse axis; each guide's drop 3δ² / 5L strays the other axis   |
| `splitTube`                           | A thin tube slotted along its length between closed collars, printed standing: a torsion pivot                                                                                                                                                | G (2πr − s) t³ / 3L (Roark: an open section), about a hundredth of the closed tube's                                                                                                    | √3 G t θ / L E (the shear as a tensile strain); warns that its twist shears the layers |
| `butterflyPivot`                      | Four blade pairs in series, all turning about one axis, the drift of each pair running against the next's (Henein et al. 2003): a pivot that keeps its axis                                                                                   | `butterflyPivotModel`: a pair 8EI/L × (1 + 3a/L + 3a²/L²), a the blades' inner ends from the axis; the pivot a quarter of that; `drift` from the beam solver                            | t/L × (2 + 3a/L) at a quarter of the turn                                              |
| `rollingJoint`                        | Two rollers held by crossed bands, one each way: they roll on each other with no friction or play (a CORE). Four parts: two rollers standing, two bands flat                                                                                  | `rollingJointModel`: none of its own; it turns twice as far as the contact moves, until a roller meets a lug                                                                            | t / 2ρ at every angle, ρ = R + t/2 (Halverson et al. 2007)                             |
| `xyThetaStage`                        | The XY stage with a cartwheel on its stage: x, y and a turn about z                                                                                                                                                                           | `xyThetaStageModel`: the guides' 2 E w t³ / L³ (a little less at the hub, as the guides turn); about z the cartwheel in series with the stage turning, 2 E A c² / L + 2 E I / L a guide | the guides' 3tδ / L² or the spokes', the worse                                         |
| `snapHook`                            | A cantilever with a hook: pushed in it deflects and springs back behind the catch                                                                                                                                                             | the leaf's; `force` at the undercut, `insertion` and `removal` with friction μ (BASF, Bayer); a μ past 0.6 warns (`flexure.friction`)                                                   | 3ty / 2L² at the undercut y                                                            |
| `ratchetWheel`, `ratchetPawl`         | Saw teeth on a pin and a leaf pawl: a one-way click                                                                                                                                                                                           | `ratchetModel`: the pawl's `lift` a tooth high and the `click` along the rim, with friction μ; a μ past 0.6 warns (`flexure.friction`)                                                  | the pawl's, at the tooth height                                                        |
| `foldedGuide`                         | A shuttle on two folds, each a beam out to a floating truss and back to an anchor: a compound guide in a shorter box                                                                                                                          | E w t³ / L³                                                                                                                                                                             | 3t(δ/2) / L²; no drift                                                                 |
| `pinJoint`                            | A pin, a ring with an arm and a cap, printed in place a support gap apart: the joint to compare the flexures against                                                                                                                          | not compliant: `pinJointCheck` reads the printer's fit and support gap, and gives the ring's play                                                                                       | —                                                                                      |
| `snapPin`, `snapSocket`               | A barbed, slotted peg that clicks into a hole, printed standing. These live in `@rulecad/fixings` now and are passed on here unchanged                                                                                                        | `snapPinModel`: two snap hooks' worth of `force`, `insertion` and `removal`                                                                                                             | 3ty / 2L² in each half                                                                 |
| `travelStop`                          | Two posts at a leaf's tip where the strain limit says its travel must end, less a margin: the rule as a shape                                                                                                                                 | —                                                                                                                                                                                       | `at`: factor × travel(strainLimit)                                                     |
| `contactLeaf`                         | A leaf with a stop bar beside it: free until the beam touches, stiffer after; two rates in one spring                                                                                                                                         | `first` the leaf's, `second` a cantilever propped at the stop (12EI / b²(3a + 4b), b past the stop), meeting at `contact`                                                               | 3tδ / 2L² before contact, then the larger of the root's and the stop's moments         |
| `parallelogram`                       | A four-bar with a notch hinge at each corner: the coupler moves sideways and stays parallel, rising a little                                                                                                                                  | 4K / L² at the coupler                                                                                                                                                                  | the hinges' at θ = asin(δ / L)                                                         |
| `tweezers`                            | Two arms on a fixed-guided spring: squeeze to close the jaws; the simplest compliant gripper                                                                                                                                                  | E w t³ / L³ at the fingers                                                                                                                                                              | 3tδ / L² at a squeeze δ                                                                |
| `gripperJaws`                         | Two jaws, each on a parallel guide with a stop both ways, resting closed and opened by a servo's double horn: the springs grip, so it holds with the power off                                                                                | `gripperJawsModel`: the guide's 2 E w t³ / L³ in series with the bar's 3 E I / l³, the grip k (w - g) / 2 on an object w across                                                         | the guide's 3tδ / L² at the horn's stroke                                              |
| `curvedLeaf`                          | A leaf drawn as an arc, so its rest is the middle of its working range: a spring that works from a loaded rest. `length` is the chord, root to tip, and `rise` the arc's bow off it, at most half the length (a half circle): more is refused | E w t³ / 4L³                                                                                                                                                                            | 3tδ / 2L² from the curved rest, either way; `preset` t / 2ρ already in the curve       |
| `angleStop`                           | Posts at a pivot's arm end where its strain limit says the turn must end, less a margin                                                                                                                                                       | —                                                                                                                                                                                       | `angle`: factor × angle(strainLimit)                                                   |
| `fourBar`                             | A four-bar on four short flexures: a crank-rocker turns a small swing into another; crank = rocker and coupler = ground make a parallelogram                                                                                                  | `fourBarModel`: K = 1 / ∫ dx / EI at each joint, the crank's torque dU/dθ from the joints' ½ K ψ²                                                                                       | t ψ / 2l at the most turned joint (ψ its turn)                                         |
| `sliderCrank`                         | A crank, a coupler and a slider on a parallel guide, every joint a flexure: a press near the toggle, a pump's stroke                                                                                                                          | `sliderCrankModel`: the joints' and the guide's energy; the push (T - dU/dθ) / \|dx/dθ\|                                                                                                | the joints' and the guide's 3tδ / L²                                                   |
| `bridgeAmplifier`, `rhombusAmplifier` | Four links on in-line flexures between input and output blocks (the bridge) or corners (the rhombus): the input pushed apart, the output comes together about cot α times as far                                                              | 2K / L² sin²α at the input; the beam solver's ratio beside cot α                                                                                                                        | t Δα / 2l, Δα from cos α' = cos α + u / 2L                                             |
| `leverAmplifier`                      | One link on one flexure, pushed a from its pivot, its far end b out moving b / a times as far                                                                                                                                                 | K / a² at the input                                                                                                                                                                     | t (u / a) / 2l                                                                         |
| `tiltedBistable`                      | A shuttle on two straight leaves tilted toward it: pushed past the roots' line it snaps on and stays (Jensen and Howell)                                                                                                                      | 2 (EA/L sin²α + 12EI/L³ cos²α) at rest; the snap from the beam solver                                                                                                                   | the solver's, along the way over                                                       |
| `buckledSwitch`                       | A strip printed longer than its frame, squeezed past buckling when fitted: it bows either way, and switches with the same push each way (Vangbo)                                                                                              | buckles at 4π²EI / L²; rises (2/π) √(L s - π²t²/3); the snap from the beam solver                                                                                                       | the solver's, fitted and switched                                                      |
| `tiltedTristable`                     | Two tilted-leaf bistables in series: the frame's leaves carry a stage, the stage's leaves carry the shuttle. It rests in three places: as printed, one pair over, both over (Oh and Kota)                                                     | each pair's rise L sin α; the rests and the pushes from the beam solver                                                                                                                 | the solver's, along the way through both                                               |
| `forceGauge`                          | A platform on a parallel guide with a needle, and a post with a tick cut every `step` newtons where the beam solver puts the needle: a spring balance printed in one piece                                                                    | 24EI / L³ (two fixed-guided leaves); the solver's with the rounds                                                                                                                       | 3tδ / L² at the range, kept under half the limit                                       |
| `slipClutch`                          | A hub with curved arms, a bump on each tip in a notch of the ring round it: past a set torque the bumps ride out and it clicks round. A torque limiter and a detent                                                                           | each arm EI / r³ (φ/2 - sin 2φ / 4) at its tip; slips at n r P (μ + tan α) / (1 - μ tan α)                                                                                              | the solver's at the bump's lift, kept under half the limit                             |

L length, t thickness (across the bend), w width (up the print), R a notch's radius, h an arch's rise, l a strip's length, s a spoke's length, r a hub's radius, y a hook's undercut, I = wt³/12, J a bar's torsion constant, θ an angle in radians. Each
`<name>Model(shape, material)` gives `stiffness`, `strain(travel)`, `travel(strain)` and `stress(travel)`; the notch
hinge's are in angles.

## Printed flat

Every flexure is drawn with its length along x, bending along y, and its width up z. Printed that way, it bends
within its layers, where the filament's own strength is. A flexure that bends across its layers pulls them apart,
and that's the one that snaps.

Every flexure is a closed solid: each edge of each face has exactly one edge running back along it, so a design on the
Manifold engine reads it without falling back to JSCAD, and a slicer has nothing to repair. (The seams JSCAD's unions
leave where one block meets another are joined, as `@rulecad/shapes`' `seal` joins them.) The one exception is
`rollingJoint`'s fitted view (`part: 'all'`): four parts laid against each other to be seen, not printed as one.

`printable(part, printer)` says how it prints, as findings like `@rulecad/printcheck`'s: the
thickness in whole extrusion lines (and at least two of them: `line` and `wall_min` from the printer's rules), the
width in whole layers, and the strain at the travel against the material's `strainLimit`. Give it `stop: false` and it
warns that nothing bounds the flexure's travel before the limit; give it the stop's travel and it checks that against
the limit. `travelStop` draws the stop where the limit says. The part carries what the check needs beyond the
printer: `{ thickness, width, travel, stop, material, model }`, the material (with its `strainLimit`) and the
flexure's model (`leafModel` and the others) to check the travel and the stop by. It is called as every package's
`printable` is, `printable(model, printer)` (#490); the old form, `printable(shape, printer, material, model)`, gives
the same for one more release.

The printer is its values in mm, worked out: `{ line: 0.42, layer: 0.2, wall_min: 0.84 }`. A figure still written as a
rule (the X1C's rule set says `wall_min` is `line * 2`), or missing, is refused by name (`flexure.printer`), as it is
by every print check here (the lattice, sheet and four-bar models' findings, `splitToothGearModel` and
`lamina`, each with its own code): cad works the rules out before a design sees them; outside cad, resolve the rule set
first. `printerOf(what, printer)` is that check, for a print check of your own.

## Bent for real: the elastica

Beam theory holds while a leaf's travel is a few times its thickness. Past that the leaf curls, its tip comes nearer
along x, and it stiffens. `elastica(leaf, material, { force })` or `{ travel }` integrates Euler and Bernoulli's beam
with its exact curvature along the leaf (Bisshopp and Drucker 1945), and gives the tip's travel, how much it has
shortened and turned, the strain at the root, and the secant stiffness. `leafFlexed(leaf, material, load)` draws the
leaf bent, for a picture of the spring at work or a fit check at full travel. Checked against the published values:
tip travel 0.3017 and 0.4935 of the length at load parameters PL²/EI of 1 and 2. It follows the leaf until its tip has
turned nearly square to the push: a travel of up to 0.85 of the length, a force of up to 30 EI / L². Past that, and a
force below 0, are refused by name (past it the sums ran away: a travel of 0.9 of the length took 15 s to answer a
force of 10³⁰⁶ N).

```js
import { elastica, flexureMaterial } from '@rulecad/flexures';
import plaRules from '@rulecad/rules/pla.json' with { type: 'json' };

const r = plaRules.rules, pla = flexureMaterial({ modulus: r.modulus.value, strength: r.strength.value, density: r.density.value, name: 'PLA' }); // the kit's PLA, as at the top
elastica({ length: 40, thickness: 0.84, width: 8 }, pla, { travel: 20 });
// { force: 1.30, travel: 20, shortening: 6.6, angle: 0.79, strain: 0.018, stiffness: 0.065, centreline: [...] }
```

## Out of the plane: the LET joint

Every flexure above bends within its layers. The LET joint is the one that doesn't: it is the natural hinge for a
flat sheet, a slot pattern whose torsion bars twist about an axis lying in the sheet, so a panel folds up out of the
bed. Printed, its bars twist about an axis in the layer plane and its end bridges bend across the layers, so PLA
cracks here sooner than anywhere else: PETG, nylon or TPU, and a sheet several layers thick. `letJointModel` gives the
joint's stiffness, each half-bar's twist and each bridge's bend at an angle, and the angle a strain allows.

## Folding: sheets printed flat that fold up

A lamina-emergent mechanism is printed as a flat sheet and folds up out of it: panels joined by hinges that lie in
the sheet. Here a hinge is either an array of LET joints or a living hinge (a thin web on the bed, with the panels'
sides above it sloped back at 45°). In the pseudo-rigid-body model each hinge is a row of pins: an LET joint turns
about its centre on the sheet's mid-plane, a living hinge about the middle of its web. So a folded pose is the panels,
and the lands between an array's joints, turned about those pins, and it can be checked before anything is printed.

**LET arrays.** `letArray` draws `series` LET joints one after another across the fold and `parallel` side by side
along it, between two panels; `letArrayModel` gives its stiffness, its strain at a fold and the fold a strain allows.
Joints in series share the angle, so the hinge folds further for the same strain; joints in parallel share the moment.
One joint folds until the rigid parts either side meet: its pinch.

```js
import { letArrayModel, flexureMaterial } from '@rulecad/flexures';
const petg = { ...flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' }), nu: 0.38 };
const m = letArrayModel({ width: 30, thickness: 1.2, bar: 0.84, slot: 1, bridge: 1.5, series: 4 }, petg);
m.strain(Math.PI / 2); // 0.0065: 0.65% at 90°, against PETG's 1.25%
m.stiffness;           // 1.72 N·mm a radian: 2.70 N·mm holds a wall at 90°
m.across;              // 24.72 mm of sheet the four joints take across the fold
```

One such joint folds 43.4° within PETG's limit, so four in series fold 90° at 1.93 times the margin.

**A sheet that folds.** `foldSheet(sheet, folds)` takes panels (outlines in the flat sheet) and hinges (a line, the
panel on each side, and the hinge's sizes), and draws the sheet flat as printed, in one piece, or folded (`folds` in
degrees for each hinge; a positive fold lifts its `to` panel off the bed). Where two arrays' bands meet near a corner
they can cut a bit off a panel that no hinge holds; that bit is left out, so nothing prints loose. Two arrays whose
joints would meet at a corner (wider than the panel left between their bands) are refused (`fold.strips`): they would
print joined. `foldSheetModel`
gives each hinge's model and where every body is at a set of folds.

`foldCheck(sheet, material, { poses })` checks each pose on the way from flat, in `steps` stages (default 6):

- `fold.strain`: each hinge's strain against the material's limit, and how far it may fold. The material needs its
  `strainLimit` (`flexureMaterial` gives it): one without is refused as `fold.material`, since its folds would go
  unchecked
- `fold.pinch`: a hinge folded past its pinch
- `fold.clash` and `fold.clearance`: any two rigid bodies (panels and lands) that overlap, or come nearer than the
  clearance (default 0.2 mm), and how far from flat that happens
- `fold.loose`: a bit of panel left out of the print

The bodies are the panels less their hinges' bands, each the sheet's thickness. The bars and webs bend, so they are
left out of the clash check; the strain check covers them. Its geometry is manifold-3d's, so `foldSheet` and
`foldCheck` are async.

The workspace example `flexures/tray` is a tray printed flat in PETG: a 60 mm base and four 20 mm walls, each wall on
four LET joints in series. Folded to 90°, each joint sees 0.65% strain and every two parts stay over 1.2 mm apart on
the way up. Half of each wall's height goes into its joints, so it stands about 10 mm above them. It weighs 7.2 g
(PETG 1.27 g/cm³, an estimate). The walls spring back flat unless something holds them: a latch, or what the tray
holds. The assembly `flexures/tray-fit` shows it flat and with its walls standing (its `tray.fold` pose), and checks
the block it holds against both.

**The Miura fold.** `miura(p, fold)` draws a Miura sheet: parallelograms with sides `a` and `b` at `angle`, in `rows`
and `columns`. It is printed flat as panels on a web over the whole sheet, so the first layer is the whole sheet. Each
panel is set back from its creases by half the web's width and sloped back at 45°. A Miura sheet folds rigidly: one
number, `fold` (the facets' tilt off the bed, 0 flat to 90° folded flat), sets every crease, and the facets keep their
sides and angle. `miuraModel(p, material)` gives the sheet at a fold (its cell, its size, its vertices, every crease's
turn and whether it closes the panels' tops), each crease's strain and pinch, and the furthest it folds before a crease
strains past the limit or pinches. On a 0.4 mm web 2 mm wide, PETG folds a Miura sheet only 3.6°: Miura sheets want a
material that stretches, such as TPU or polypropylene, or a web much wider than its thickness.

| Quantity                                             | Formula                                                                                                                         | Source                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| LET array stiffness                                  | m k / n, n joints in series and m in parallel, k one joint's                                                                    | springs in series and in parallel, as Jacobsen et al. 2009 build the single joint |
| LET array strain at a fold θ                         | one joint's strain at θ / n                                                                                                     | the same                                                                          |
| LET joint pinch                                      | π - 2 atan(h / 2c), c = slot / 2 + bar + slot, from the pin to the rigid parts' ends                                            | geometry                                                                          |
| Gap between the panels folded flat                   | p (sin(π / n) + sin(2π / n) + ... + sin((n - 1)π / n)) - h, p the joints' pitch                                                 | geometry                                                                          |
| Living hinge strain                                  | t θ / 2l, t the web's thickness and l its width                                                                                 | Howell 2001 (small-length flexural pivot)                                         |
| Living hinge pinch                                   | π - 2 max(atan(t / l), atan((h - t / 2) / (l / 2 + h - t))), the panels sloped back 45°                                         | geometry                                                                          |
| Miura cell at a tilt θ                               | H = a sin θ sin γ, L = √(a² - H²), V = a b cos γ / L, S = √(b² - V²); vertex (i, j) at (i L + (j mod 2) V, j S, (i mod 2) H)    | derived here; the same cell as Schenk and Guest 2013                              |
| Miura crease turns                                   | between columns 2θ; between rows acos((H²S² - H²V² + L²S²) / (H² b² + L²S²))                                                    | the facets' normals                                                               |
| Kresling sides                                       | a² = h² + 2R²(1 - cos φ), b² = h² + 2R²(1 - cos(φ - 2π/n)), polygon side 2R sin(π/n)                                            | geometry                                                                          |
| Kresling's second stable state                       | twist π + 2π/n - φ0, height² = a² - 2R²(1 - cos φ1) (both states keep a and b)                                                  | derived here from Guest and Pellegrino 1994's geometry                            |
| Kresling's panels between the states                 | each side and diagonal a bar E t (2A / L) / L, A its triangle's area: an estimate                                               | estimate                                                                          |
| A Kresling crease's turn, printed to the other state | the change in its fold; at the floor and ring, the change in the triangle's lean about its edge, atan2(u_z, u · out)            | geometry                                                                          |
| Waterbomb side creases' droop                        | e_m = δ + acos(cos(π/n) / ρ), ρ = √(cos²(π/n) cos² e_c + sin² e_c), δ = atan2(sin e_c, cos(π/n) cos e_c), from c · m = cos(π/n) | derived here: each sector keeps its angle π/n                                     |
| Waterbomb's end                                      | sin e_c = cos(π/n): the corner creases fold 180°, the side creases 180° - 360°/n                                                | the same                                                                          |

**The Kresling fold.** `kreslingModel({ sides, radius, height, twist }, material)` is a tube of triangles between two
polygons, the top turned against the bottom. Its triangles are fixed by one stable state; with the same triangles it
stands again at a second, shorter and turned further, and between the two its panels must stretch, so it snaps from one
to the other (it is bistable, not rigid-foldable). The model gives both states with each crease's fold, the flat
pattern, and with a `panel` thickness the energy and force at any height, the barrier between the states and the most
stretch on the way. With a `hinge` it gives each state's crease strain and the web width a crease would need for the
material's limit. Six sides on a 20 mm radius, 30 tall turned 100°, stands again at 20.64 mm turned 140°; its
diagonals fold over 150° there, which a 0.4 mm PETG web would need over 40 mm of width to take. Flat, a Kresling
cell wants a material that bends far. In TPU (the rule set `tpu`), printed standing in one of its states, it is drawn:

```js
import { kreslingTube, kreslingTubeModel, waterbomb, waterbombModel, flexureMaterial } from '@rulecad/flexures';
import tpuRules from '@rulecad/rules/tpu.json' with { type: 'json' };

const t = tpuRules.rules;
const tpu = flexureMaterial({ modulus: t.modulus.value, strength: t.strength.value, flex_strain: t.flex_strain.value, density: t.density.value, name: 'TPU' });
const tube = { sides: 6, radius: 20, height: 30, twist: 100, wall: 0.8, panel: { thickness: 1.6 }, hinge: { flex: 4 } };
const k = kreslingTubeModel(tube, tpu);
k.turns;    // { side: 65.35, diagonal: 49.05, floor: 30.24, ring: 30.24 } degrees, printed to the second state
k.strain;   // 0.1140: 11.4% on the 0.8 mm webs, 2.19 times under TPU's 25%
k.overhang; // 37.19 degrees from vertical, its steepest underside
k.grams;    // 4.68
kreslingTube(tube); // one piece, standing on its floor
```

**The Kresling tube in TPU.** `kreslingTube(p)` draws the tube standing in the state it is given (`height`, `twist`):
a solid floor (`cap`, 1.2 mm) under the bottom polygon, the wall of triangles `wall` thick out from the axis, and a ring
on the wall's top (`rim`, 2 mm) that keeps the top a polygon. Each triangle carries a panel inside it, `panel.thickness`
in all, set back from its three creases by the web (`hinge.flex`) and sloped back 3:1, so the creases bend and the
panels do not. The wall's own lean is about 19° on these sides; the panels' slopes add to it, and 3:1 keeps the steepest
underside under the 45° the printer takes. `kreslingTubeModel(p, material)` gives both states, each
crease's turn from the printed state to the other (the sides, the diagonals, and the floor's and ring's edges), each
web's strain t ψ / 2l there (t the wall, a little more than the web's true thickness square to a leaning face, so the
strain is not understated), the panels' stretch and the push over the barrier (the panels as bars, an estimate), the
steepest underside of the drawn solid, and the grams. Printed, it is stress-free in its first state; pushed down and
turned, it snaps to the second. In PETG the same webs see 11.4% against a limit of 1.25% and it fails by name
(`flexure.strain`). The kit's slicer check (`@rulecad/printcheck`, 0.2 mm layers, 45°) passes the floor, the ring and
one piece, and finds no face leaning past 45° (the steepest underside is the model's 37.19°). Sliced, it warns of two
things, both on the wall and its panels between 9 and 24 mm up:

- `print.overhang.sliced`: 34.6 mm² of layers lie out past what the layer below holds, "needs supports or another
  orientation". It is spread thinly over those layers, about half a square millimetre each, not one ledge. Supports
  inside a 40 mm tube would be hard to take out: look at the wall in your slicer's preview, and add supports only
  where the preview shows an edge hanging in the air.
- `print.islands`: 24 islands of 0.3 to 0.4 mm², from 8.9 to 23.1 mm up, each a speck under a line wide that starts
  on nothing. The printer lays each on air: look for them in the preview too, and clean off any loose strand after
  printing.

**The waterbomb base.** `waterbomb(p, fold)` draws a waterbomb base (Hanna and others): a regular polygon of `sides`
corners on `radius`, its 2n creases from the middle to the corners and to the sides' middles, each sector a triangle
with its angle π/n at the middle. Printed flat in TPU it is the Miura's build, the web over the whole sheet and a panel
on each sector. Folded, the middle stands up and the corners and sides go down, the side creases further: one number,
the corner creases' droop `fold`, sets all of them while every sector keeps its angle. `waterbombModel(p, material)`
gives the side creases' droop, every crease's fold, the middle's height and the reach, each web's strain and the side
creases' pinch, the furthest fold that passes, and the grams. Four corners on 40 mm, panels 1.6 on webs 0.4 thick and
5.2 wide, fold to the end (45°, the side creases hanging straight down, the corner creases folded flat) at 12.08% in
TPU, 2.07 times under its limit, in 3.97 g; in PETG the same webs stop the corners under 10°.

## Pinned where it must be: the constant-force mechanism

`constantForce` is a slider-crank whose coupler is a leaf fixed to the slider (Howell, Midha and Murphy 1994): pushed
in, the slider's force is there almost at once and holds within ±5% from the first millimetre to about a quarter of
the leaf's length, because the leaf bends further as the crank's lever shortens. The ground pin sits a little beside
the slider's line (the model's `offset`), so the leaf prints straight and the crank starts at its rest angle. The crank turns too far for any
flexure, so it is pinned: `constantForce` draws the coupler (a slider block, the leaf, a boss at its tip) and
`constantForceCrank` the crank with a boss at each end, for pins of filament. `constantForceModel` gives
`force(stroke)`, the `flat` stretch, the leaf's `strain(stroke)` and the stroke a strain allows. The force scales
with the leaf's thickness cubed: 1.7 N at three lines (1.26 mm) on a 40 mm leaf 8 mm wide in PLA, 13 N at six. The
`crank` is half the leaf's length unless given, and never longer than the leaf: a leaf shorter than its crank stands on
end before the stroke is over and the slider jams, so that is refused by name (`flexure.geometry`, field `crank`).

## Gripper jaws: a servo opens, springs grip

`gripperJaws` draws a two-jaw gripper for a hobby servo, printed flat in one piece. Each jaw sits on a parallel guide
(two leaves, so it slides without turning) and rests closed, its face half the gap `jaws.gap` from the middle. The
servo's double horn turns between the jaws' bars and pushes them apart to open. Let go, the guides spring back and
grip whatever is between the jaws. The servo only opens, so the gripper holds with the power off and the servo never
stalls on a load. Each guide has a contact stop both ways: a tongue from the root block between its leaves, its round
end in a slot in the moving fork, stopping the jaw `stop.open` out and `stop.close` in.

Why the horn opens and the springs close: a horn's arm pushes only with the round of its tip, and only in directions
within 90° of where the arm points. Turning between two bars it points outward at both, so its tip's top meets each
bar's flat inner face cleanly, with the lever r cos a. Pushing the jaws closed from between them would need the side
of the arm on a corner.

```js
import { gripperJaws, gripperJawsModel, flexureMaterial } from '@rulecad/flexures';
const p = { width: 16, leaf: { length: 37, thickness: 0.84, apart: 14, fillet: 1 }, bar: { inner: 14, width: 5 },
  horn: { reach: 18, open: 65 }, jaws: { from: 20, to: 30, gap: 2 }, stop: { open: 4.8, close: 0.85, tongue: 10 } };   // mm and degrees
const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 });
const m = gripperJawsModel(p, petg, { torque: 176.5, payload: 0.1, accel: 300 });            // an SG90 (N·mm), 100 g
m.stroke;     // 4.56 mm each jaw opens
m.grip(10);   // 2.73 N a jaw on an object 10 mm across
m.rated;      // 9.41: the narrowest object held twice over
m.at;         // where the root blocks, forks, stops and bars are, to build a palm round it
gripperJaws(p);                  // the shape, at rest; { part: 'ground' | 'upper' | 'lower' } for one piece of it
```

The model's findings, in the kit's one shape (`level`, `text`, `code`, `values`): `gripper.drive` (the stroke and
the push), `gripper.servo` (the servo against the springs, at full open where its lever is shortest and the springs
pull hardest), `gripper.bar` (a warning when the bar bends more than a tenth as much as the guide), `gripper.grip`
(what the grip holds, and on which sizes), `gripper.holds`, `gripper.stop` (each stop, and how far a jaw goes when
the servo drives the horn on past open at its full stall torque, as a stalled servo pushes, against `travelStop`'s 0.8 of
the strain limit: the horn turns until the stops hold it, or through to 90°, its toggle; held with less than the
margin asked while the toggle's travel is past 0.8, it warns), the leaves' print findings
(`flexure.lines`, `flexure.stop`, `flexure.strain`) and `gripper.mass`. `rests` names each default it leaned on.
Bad input is refused by name before any sums, with what would be accepted.

| Quantity                   | Formula                                                                                                                                                                                                                                                            | Source                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Horn at rest               | r sin a + tip = bar's inner face, so a = asin((inner - tip) / r)                                                                                                                                                                                                   | geometry                                                     |
| Stroke                     | r sin(a_open) - (inner - tip)                                                                                                                                                                                                                                      | geometry                                                     |
| Push on each bar           | T / (2 r cos a), T the servo's stall torque times `share` (0.6) to open; driven past open, the whole stall torque                                                                                                                                                  | statics; the share is an estimate, as the kit's grip check's |
| Guide                      | 2 E w t³ / L³; its drop 3δ² / 5L                                                                                                                                                                                                                                   | Howell 2001                                                  |
| Bar                        | 3 E I / l³, I = w b³ / 12, from the fork to the jaws' middle                                                                                                                                                                                                       | Young and Budynas 2002                                       |
| Jaw                        | 1 / (1 / guide + 1 / bar)                                                                                                                                                                                                                                          | springs in series                                            |
| Grip on an object w across | k (w - gap) / 2 a jaw, up to the widest that goes in, gap + 2 stroke - 2 print gaps                                                                                                                                                                                | Hooke's law                                                  |
| Held                       | 2 μ grip against m (g + a), at the margin asked                                                                                                                                                                                                                    | Coulomb friction; μ 0.4 is an estimate                       |
| Tongue                     | 1 / ∫ (ℓ - s)² / E I(s) ds at its pin                                                                                                                                                                                                                              | unit-load method, Young and Budynas 2002                     |
| Driven past open           | each tip d = r sin a - (inner - tip) out; its jaw x from x + F(x) / k_bar = d, F(x) = k_guide x + k_tongue (x - stop) past the stop, the bar 3 E I / l³ from the fork's front to the tip (r cos a in front of the axis for the upper arm, behind it for the lower) | springs in series and in parallel                            |
| Held by the stops          | (F upper + F lower) r cos a = the stall torque, the first angle it reaches it; if it never does, the horn turns to 90° and d = r - (inner - tip)                                                                                                                   | statics                                                      |

The grip rises with the object's width, so the gap at rest picks the sizes a gripper is for. The arm's jaws
(below) rest 2 mm apart: 50 g held twice over from 5.7 mm across, 100 g from 9.4 mm, up to 10.5 mm.

### Against the arm's hand-built gripper

The workspace example `examples/bench` has both on the arm: `arm/gripper`, drawn by hand (each finger on one long
leaf, the horn closing them), and `arm/jaws`, this generator with a palm round it (the same yoke block and screws,
the same SG90 and horn, the servo on two posts above the print). `arm/jaws-check` sweeps the horn from rest to open:
nothing collides, and the horn clears the front post by 0.5 mm at rest.

|                                   | Hand-built `arm/gripper`                                                              | `arm/jaws`                                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Printed                           | 37.1 g in one print (3 pieces in its check)                                           | 53.5 g in one print: 39.3 g of jaws and stops, 14.2 g of yoke block, spine and posts                                                                                                                 |
| Grip                              | 1.46 N a finger, on anything up to 8 mm                                               | 0.68 N/mm a jaw past the 2 mm gap: 2.05 N at 8 mm, 2.91 N at 10.5 mm                                                                                                                                 |
| 50 g at 300 mm/s²                 | 2.3 times over                                                                        | 2 times over from 5.7 mm across                                                                                                                                                                      |
| 100 g (the upright arm's payload) | 1.2 times: warns                                                                      | 2 times over from 9.4 to 10.5 mm across                                                                                                                                                              |
| Rests on                          | the lever 0.38 (an estimate) and μ 0.4                                                | μ 0.4 and the servo's share 0.6 (estimates); no lever                                                                                                                                                |
| Contact                           | the horn's arm passes through the finger's flat (25 mm³ overlap allowed in its check) | the horn's tip on the bar's flat face                                                                                                                                                                |
| Servo                             | holds the grip, stalled, while it carries                                             | opens, then lets go; 2.1 times the springs at full open                                                                                                                                              |
| Stops                             | none                                                                                  | both ways on each jaw; the servo driven on at its full torque stalls at 69° with a jaw at 4.98 mm, which bends the leaves to 75% of their strain limit; the stops resist 2.16 times its stall torque |
| Tool point                        | 85 mm from the yoke's screws                                                          | 105 mm                                                                                                                                                                                               |

Swapped into the upright arm (`arm/arm-upright`, the jaws on the forearm's yoke in the gripper's place), with the
arm's tool mass (`lift.tool_mass`, 0.148 kg with the hand-built gripper) raised by the jaws' extra 16.4 g to 0.164 kg,
the arm still checks clean: nothing collides through its poses, the shoulder's motor has 2.13 times the torque it
needs (1.204 N m against 2.563; 2.22 times with the hand-built), the elbow's 5.57 times (6.88), the tool still reaches
its whole box with 66 mm to spare, and the accuracy budget moves from 2.361 to 2.376 mm against 2.5.

So it can replace it: it holds the upright arm's 100 g where the hand-built one warns, with no estimated lever and no
stalled servo, at 16.4 g more and 20 mm more reach. What it gives up is range: twice over at 100 g only on objects
9.4 to 10.5 mm across. A different object size wants a different gap at rest.

## Linkages, amplifiers and things that click

A compliant linkage is a rigid machine with each pin replaced by a short flexure. The pseudo-rigid-body model
(Howell 2001, chapter 5) moves its links as the rigid machine's would, and puts a torsion spring at each pin: a joint
of length l and thickness t is as stiff as 1 / ∫ dx / EI along it, which is EI / l without rounds, and a turn ψ
strains it t ψ / 2l. The input needs the torque the springs' energy asks. Each joint's flexure lies on the line halfway
between its two links, and rounds into a disc (a knuckle) on each, so no corner it meets is square. Every model here
also runs the beam solver on the drawn flexures, where the springs-and-pins sums stop being enough.

```js
import { fourBar, fourBarModel, bridgeAmplifierModel, tiltedBistableModel, buckledSwitch, buckledSwitchModel, flexureMaterial } from '@rulecad/flexures';
import plaRules from '@rulecad/rules/pla.json' with { type: 'json' };

const r = plaRules.rules, pla = flexureMaterial({ modulus: r.modulus.value, strength: r.strength.value, density: r.density.value, name: 'PLA' }); // the kit's PLA, as at the top
const flex = { length: 6, thickness: 0.84 };
const m = fourBarModel({ ground: 40, crank: 15, coupler: 40, rocker: 30, angle: 60, width: 6, flex }, pla);
m.kind;          // 'crank-rocker'
m.swing;         // [5.2, 5.3] degrees down and up before a joint reaches PLA's 0.90%
m.torque(10);    // 72.7 N·mm at the crank, 10° on (the beam solver: 72.6)
const s = buckledSwitchModel({ length: 50, thickness: 0.84, width: 6, squeeze: 0.4 }, pla); // the frame's default base, 12 mm
```

The figures for that four-bar, and for one of each of the others, all in PLA, 6 mm wide, joints 6 mm by 0.84 mm, each
part at its defaults (the switch as called above):

| Part                                   | What the model says                                                                                                                                                 | Grams                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `fourBar`, links 15, 40, 30 on 40      | each joint 153.9 N·mm a radian; swung ±2.6° (to half the limit) the rocker turns 0.9°                                                                               | 5.2                    |
| `bridgeAmplifier`, links 20 at 10°     | cot 10° = 5.67; over 0.1 mm the rigid links give 5.93 and the drawn flexures 5.76; the strain limit stops the input at 0.516 mm (the links would lie flat at 0.608) | 5.7                    |
| `tiltedBistable`, leaves 30 at 8°      | rises 4.18 mm; 7.12 N switches it, 1.00 mm in; it rests again 5.95 mm down, and 1.16 N brings it back (1.76 N on a rigid frame); 1.65% on the way                   | 13.7                   |
| `buckledSwitch`, strip 50 squeezed 0.4 | the frame gives 0.082 mm; the strip pushes its pockets with 15.2 N and bows 2.19 mm; 6.74 N switches it either way; 1.6%                                            | 10.6 (strip and frame) |

In the kit's PLA, whose limit is 0.90%, the four-bar and the bridge pass, and the two bistables fail `flexure.strain`:
they snap through at 1.65% and 1.62%, past what PLA keeps. They show how each part works; to print one that lasts, give
it thinner or longer leaves, or a tougher material, and check it again. The switch's frame counts too: the strip's
push opens it, and what it gives comes off the squeeze. The frame's default 12 mm bar gives 0.082 mm, about a fifth of
the 0.4 mm squeeze. A shallower bar gives more, and past a quarter of the squeeze the switch warns `switch.frame`, as
the frame's stiffness then counts as much as the strip's: with `base: 10` the frame gives 0.120 mm, the strip bows
2.03 mm and 5.49 N switches it, at 1.39% and 9.6 g.

- **The slider-crank** pushes its slider with (T - dU/dθ) / |dx/dθ| for a torque T at the crank (virtual work, T in
  N·mm). The push grows as the crank and coupler come into line, the press's toggle. The slider rides a parallel
  guide, so it drops 3δ² / 5L at a stroke δ. The coupler carries that push through each joint's flexure, a thin strip
  that buckles under it: `linkage.buckle` holds the push to half of 4π² E I / l² (Euler, the strip held from turning
  at both knuckles, taken as carrying the push along it), so 200 N·mm on a 15 mm crank with a 35 mm coupler at
  100° pushes 14.75 N and passes, where 200 N·m would push 14,750 N on joints 6 mm long that buckle at about 870 N,
  and fails.
- **The bridge and the rhombus** move their outputs cot α times their input for the rigid links. The flexures stretch
  and shear a little, so the drawn bridge gives less (the solver's `solved`). A bridge pushed past flat toggles, and
  the model fails it by name.
- **The tilted-leaf bistable** prints stress-free, one piece. Pushed, its leaves squeeze and buckle. Past the line
  between their roots they push on, and it rests again short of twice its rise, because its leaves stay bent there.
  The model nudges each leaf a thousandth of its buckling load: a printed leaf has a bow to start from, where the
  solver's perfectly straight one would not. The frame is in the solver too. The leaves push their roots outward a
  few millimetres above the frame's bar, so the bar bends and the root blocks turn out, and the leaves are squeezed
  less. A bar 6 mm deep gives about 96 N/mm at each root (a² l / EI, a the roots' height over the bar's middle line,
  l the bar from the middle to a block), a fifth of a leaf's 450 N/mm along its length, and the part springs back.
  So the bar is 20 mm deep by default, and the model takes the frame as sat on its two blocks, free to spread and
  turn there: the `bistable.frame` finding gives the pull back against a rigid frame's and warns when the frame
  takes over half of it. Screwed down flat, the frame gives less, and the part comes nearer the rigid figures.
- **The buckled-beam switch** is two prints. The frame's pockets hold the strip's tabs `squeeze` nearer than they
  print, so fitted the strip is squeezed past buckling and bows. Its two states are mirrors, so it switches with the
  same push each way. A stem from its pad slides in a slot in the frame's top, which keeps the pad square, and a round
  knob on the stem is what you push and pull. The frame gives a little under the strip's push, and the model takes that
  off the squeeze (a beam sum on the frame's C). The tabs are taken as held square: a press fit, an estimate.

| Formula                                                             | Where it is used                                            | Source                                                    |
| ------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------- |
| K = 1 / ∫ dx / EI(x); EI / l without rounds; strain t ψ / 2l        | each joint                                                  | Howell 2001, small-length flexural pivot                  |
| cos μ = (b² + c² - BD²) / 2bc; keep μ within 40° to 140°            | four-bar transmission angle                                 | Norton, _Design of Machinery_, a rule of thumb            |
| x = r cos θ + √(l² - (r sin θ - e)²); F = (T - dU/dθ) / \|dx/dθ\|   | slider-crank                                                | rigid kinematics; virtual work                            |
| v = 2L (sin α - sin α'), cos α' = cos α + u / 2L; k = 2K / L² sin²α | bridge, rhombus                                             | rigid kinematics; the joints' energy                      |
| k = 2 (EA/L sin²α + 12EI/L³ cos²α)                                  | tilted bistable at rest                                     | two fixed-guided beams                                    |
| δ / H = a² l / EI                                                   | tilted bistable's frame: a root's move out for its thrust H | the bar a cantilever from its middle under the moment H a |
| P = 4π²EI / L²; h = (2/π) √(L s - π²t²/3)                           | buckled switch                                              | Euler, clamped ends; first buckled mode                   |

### Three rests, a scale and a clutch

```js
import { tiltedTristableModel, forceGauge, forceGaugeModel, slipClutch, slipClutchModel, flexureMaterial } from '@rulecad/flexures';
import plaRules from '@rulecad/rules/pla.json' with { type: 'json' };

const r = plaRules.rules, pla = flexureMaterial({ modulus: r.modulus.value, strength: r.strength.value, density: r.density.value, name: 'PLA' }); // the kit's PLA, as at the top
const t = tiltedTristableModel({ outer: { length: 45, angle: 7 }, inner: { length: 32, angle: 7 }, thickness: 0.84, width: 6 }, pla);
t.places;        // [0, 7.93, 13.31] mm down: where it rests
const g = forceGaugeModel({ length: 40, thickness: 0.8, width: 6, range: 1.5, step: 0.5 }, pla);
g.ticks;         // [{ force: -1.5, at: 5.59, long: false }, ...]: a tick for each step, mm along y
const c = slipClutchModel({ radius: 15, thickness: 1.2, width: 6, depth: 1 }, pla, { torque: 30 });
c.torque;        // { forward: 128.6, back: 48.8 } N·mm: past these it slips, each way
```

| Part                                        | What the model says                                                                                                                                                     | Grams              |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `tiltedTristable`, leaves 45 and 32 at 7°   | rises 5.48 and 3.90 mm; 2.72 N takes it to its middle rest, 7.93 mm down, and 4.89 N to its last, 13.31 mm down; 0.53 N and 0.41 N bring it back; 1.84% on the way      | 42.6               |
| `forceGauge`, leaves 40 by 0.8, to 1.5 N    | 0.266 N/mm (24EI / L³ without the rounds: 0.248); 5.59 mm and 0.96% at 1.5 N; ticks 1.84 mm apart; the needle drops 0.48 mm                                             | 7.5                |
| `slipClutch`, bore 15, three arms 1.2 thick | each arm 1.501 N/mm (the curved cantilever: 1.50); a 1 mm lift takes 2.61 N turned forward and 0.99 N back, so it slips at 128.6 and 48.8 N·mm; 0.65%; 12 clicks a turn | 7.9 (hub and ring) |

In the kit's PLA the tristable and the gauge fail `flexure.strain` (1.84% and 0.96% against 0.90%), so the gauge wants a
smaller range (1.4 N is just within it). The clutch warns: it is within the limit, but under the twice it asks. It warns
on its torque too: 30 N·mm is 1.63 times under
its weaker way's slip torque, under the twice `clutch.torque` asks.

- **The tristable** is two tilted-leaf bistables in series. The outer pair carries a stage, a bar 16 mm deep that holds
  the inner pair's roots, and the inner pair carries the shuttle. Each pair snaps over on its own, so the shuttle rests
  as printed, with one pair over, and with both: three places. The pair that switches at the lower push goes first,
  and `tristable.order` warns when the two pushes are within a tenth of each other, where a finger might take it
  straight through. The model is the beam solver on the drawn leaves, the stage's bar and the frame's bar, with the
  same small nudge on every leaf as the bistable. Shallow pairs rest in fewer places, and `tristable.rests` fails by
  name: leaves 36 and 28 at 6°, 0.8 thick, rest in only two (the inner pair springs back).
- **The force gauge** is a spring balance in one piece. A parallel guide carries a platform with a needle and a tab
  with a hole for a string or a hook, and the frame's post has a slot cut for each tick (longer at 0 and every fifth).
  Each tick is where the beam solver puts the needle under that force, so the scale follows the guide's curve, and the
  gauge needs the material to be drawn. A force along -y (toward the frame's bar) reads positive. The model checks the
  leaves' strain at the range against half the limit, the ticks' spacing (under two slots, 1.2 mm at the default 0.6 mm
  tick, fails and the drawing refuses it; cut but under 1 mm warns), and how far the needle drops away from the
  scale (3δ² / 5L). A printed leaf is often 10% to 20% off the datasheet modulus, so hang one known weight on it:
  `calibration: { load, reading }` gives the factor that corrects every reading.
- **The slip clutch** is a hub and a ring printed together, a gap apart all round. Each arm is a curved cantilever
  rooted on a lug, with a V bump on its tip in a notch of the ring. Turned past the slip torque, the bumps ride up their
  notches' flanks, the arms bend in by the depth, and the ring clicks on to the next notch. The push along the bore to
  ride a bump up is the snap-fit guides' wedge, P (μ + tan α) / (1 - μ tan α), with P the arm's force at the full
  lift. A curved arm is directional: that push along the bore bends it too, fighting the lift one way and helping it
  the other, so the model solves the lift with it on the arm's tip, each way, and reports two slip torques,
  `{ forward, back }`. Forward is the hub turned the way its arms run from root to tip (anticlockwise seen from
  above, or the ring clockwise round the hub); on the clutch above it slips at well under half the torque back that
  it takes forward. On a steep flank or a long arm the push along the bore can hold the arms out faster than it
  pushes them in: turned that way the clutch never slips, its torque that way is `Infinity`, and `clutch.lock` fails
  (on the clutch above, flanks of 55° lock forward; arms of 50° in place of 75° slip again). Friction between printed plastics is 0.2 to 0.6, so `torque` (what it must carry) passes only at
  twice that under the smaller slip torque. A flank at or past atan(1 / μ) never slips, and is refused by name. A
  friction past 0.6 warns (`clutch.friction`): the slip torques are worked out at it, but a print seldom has it.

| Formula                               | Where it is used                                                                        | Source                                       |
| ------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------- |
| 1 / k = r³ (φ/2 - sin 2φ / 4) / EI    | a slip clutch's arm, a radial load at its tip                                           | Castigliano on a circular arc, M = P r sin θ |
| T = n r P (μ + tan α) / (1 - μ tan α) | a slip clutch's slip torque, each way, P solved with the push along the bore on the arm | the BASF and Bayer snap-fit guides' wedge    |
| k = 24EI / L³; drop 3δ² / 5L          | a force gauge's guide                                                                   | two fixed-guided beams (Howell 2001)         |

### Two more bistables, and gear teeth with no play

```js
import { youngBistableModel, tensuralBistableModel, splitToothGear, splitToothGearModel, flexureMaterial } from '@rulecad/flexures';
import plaRules from '@rulecad/rules/pla.json' with { type: 'json' };

const r = plaRules.rules, pla = flexureMaterial({ modulus: r.modulus.value, strength: r.strength.value, density: r.density.value, name: 'PLA' }); // the kit's PLA, as at the top
const y = youngBistableModel({ spacing: 46, thickness: 0.84, width: 6 }, pla);
y.second;        // 60.7 degrees: the coupler's turn to where it rests again
const t = tensuralBistableModel({ length: 18, spacing: 12, angle: 7, thickness: 0.84, width: 6 }, pla);
t.solvedTension; // 21.3 N in each thin segment through the middle
const g = splitToothGearModel({ module: 2, teeth: 24, width: 6, bore: 5 }, pla);
g.hold;          // 73.7 N·mm carried with no backlash
```

| Part                                                    | What the model says                                                                                                                                                                                                               | Grams                             |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `youngBistable`, spacing 46, arms 0.84                  | 13.14 N·mm turns the coupler, 12° on; past 30.6° it turns on by itself and rests 60.7° round (the four-bar: 61.8°); 4.93 N·mm brings it back; 0.99% on the way, 0.5% held over (a margin of 0.92 on PLA's 0.90%)                  | 9.1 (mover 5.6, ground 3.4, pins) |
| `tensuralBistable`, segments 18 at 7°, anchors 12 apart | 2.66 N switches it, 1.14 mm in; past 3.06 mm it snaps on and rests 5.67 mm along; 0.85 N brings it back; 32.3 N in each thin segment through the middle on a rigid slab, 21.3 N as drawn; 0.99% (a margin of 0.91 on PLA's 0.90%) | 21.6                              |
| `splitToothGear`, module 2, 24 teeth                    | each half 16.35 N/mm, pushed back 0.1 mm: 1.63 N on each flank, 0.33%; no backlash up to 73.7 N·mm; a half closes its slit at 4.92 N (1.01%); at the hold 0.67% (a margin of 1.35 on PLA's 0.90%)                                 | 11.9                              |

In the kit's PLA the two bistables are just over the limit and fail `flexure.strain`, and the gear warns.

- **The Young bistable** is the patent's (Jensen, Howell and Roach, US 6215081, FIGS. 4a to 5b): two links. The
  ground carries two pins; the mover is two compliant arms joined by a rigid coupler, each arm turning on its pin at one
  end and fixed into the coupler at the other (class I: both arms fixed-pinned segments). As a pseudo-rigid-body model
  it is a four-bar with springs at the coupler's two joints only, since the pins are free, each γ Kθ EI / l with the
  patent's γ 0.85 and Kθ 2.65. Turned over, the long arm bends and holds the coupler there (the patent's "force loaded"
  second position). The patent gives no dimensions, so the default proportions are measured off its FIG. 4a: an
  estimate of its layout. The mover prints flat; the ground prints on its back, a bar on two feet; two filament pins
  pass through the hubs (a slip fit) into the bar (a press fit). Assembled, the mover lies on the table and the bar sits
  0.3 mm over its hubs, so they can't lift off. One foot is at the bar's end, past the short arm's pin, with a screw
  hole to fix it to a board; the other stands between the pins, clear of both hubs, so the ground stands on the table
  by itself, its centre of mass between the two. The model turns the
  coupler with a moment in the beam solver (each hub free on its pin), finds where it rests again, and checks the air
  between the arms, the coupler, the hubs and the feet over the whole swing (`young.clear`).
- **The tensural bistable** is the coupling of US 7126446 (Howell and Masters, FIGS. 1 to 3), whose thin segments
  the patent calls tensural pivots: loaded in bending and axial tension. Wilcox and Howell named the class (FTBM, 2005).
  The coupling is a thin segment from the base's anchor out to one foot of a thick compressive segment, which runs
  back past both anchors to a second thin segment, which comes in to the shuttle's anchor. At rest the thin segments
  lie straight on one line, tilted a little from square to the travel. Pushed through, the line passes square, where
  the anchors are c (1 - cos α) nearer each other along it than the chain is long: the thin segments are stretched and
  the compressive segment squeezed. So it holds by tension, and no thin part takes compression to buckle under. A
  printed one takes tens of newtons along the line, more than the leaves of a flexure guide can carry in compression,
  so two couplings are drawn as mirror images about the travel, and their pulls meet inside the shuttle. Each
  compressive segment is a slab 12 mm deep, cut back where the anchor blocks pass it. The layout is the patent's; the
  sizes are ours, the patent being a MEMS device of microns. Past the middle the chain folds on, so it rests again
  further than 2 c sin α.
- **The split-tooth gear** is the anti-backlash principle of Smith, Ricks and Morrise (US 2023/0003291 A1): each
  tooth a pair of compliant members, the mating tooth wider than the gap, the members pressed apart and pinching it.
  Here each involute tooth of `@rulecad/gears` is split down its middle, and each gap's root is cut on down too, four
  modules below the root circle by default, so every half is a long member standing on the rim. The gear is drawn
  fuller by the preload, plus what the mate's own backlash leaves. A plain mate at the standard centre then pushes the
  two halves that face it back into their slits. The mesh carries 2 F rb with no backlash: the driving half takes on
  what the trailing half lets go of. Both halves of a tooth are pushed toward their shared slit, so the preloads
  close it part way at rest (0.27 of the 0.4 mm by default); a preload that shuts it is a fail (`gear.preload`), the
  halves then locked together before any torque. The half across the slit is the tooth's other flank, the
  trailing one, so up to the hold the two halves' forces add to the same 2 F and the slit closes no further. Past the
  hold the trailing half carries nothing, and the driving half closes the slit by itself at the force that closes it
  on one half (5.11 N on its flank by default, about 115 N·mm), then bends on with its sibling. The bore is drawn the size asked: only the teeth grow. The halves
  print as walls of whole lines at the pitch circle (`gear.halves`); a printed tooth comes out about a tenth of a
  millimetre fuller or thinner, so measure the hold before relying on it.

| Formula                                                                                                                                                                            | Where it is used                              | Source                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------- |
| K = γ Kθ EI / l at each coupler joint; ε = Kθ Θ t / 2l                                                                                                                             | Young bistable's four-bar                     | US 6215081 (γ 0.85, Kθ 2.65); Howell 2001, the fixed-pinned segment                           |
| δ = c (1 - cos α); T = EA δ / 2a                                                                                                                                                   | tensural bistable through the middle          | the chain's closure, the slab rigid                                                           |
| 1/k = cos²α (∫ (r - ρ)² / EI dρ + ∫ dρ / κGA)                                                                                                                                      | a split tooth's half along the flank's normal | Castigliano, Timoshenko's shear (κ 5/6)                                                       |
| T = 2 F rb                                                                                                                                                                         | split-tooth gear's hold                       | two preloaded flanks on one tooth                                                             |
| Fclose = w / c (c the tip's movement per newton along the pitch tangent at the pitch point, bending and shear); closed at rest 2 F / Fclose of w; the stop at Fclose past the hold | split-tooth gear's slit                       | the two flanks of a tooth: their forces add to 2 F up to the hold, then the driving one alone |

## Composing mechanisms

A mechanism is several flexures placed against each other. Three helpers make that a matter of naming rather than
arithmetic:

- **`ports(kind, params)`** says where a flexure attaches: its `root` and its moving `end` as points and facing
  directions in the shape's own frame, what `moves` there (`'x'`, `'y'` or `'turn'`), and the pivot or shuttle where
  there is one. A design puts the sear's hook at `ports('constantForce', trigger).end.at`. Every kind a mechanism can
  name has one entry in `kinds.mjs`, which `ports`, `models`, the physics and `lamina` all read; a name with no entry
  there is refused with the code `flexure.kind` and a list of the names there are.
- **`size.<kind>(job, printer)`** is the model the other way round: give the travel, the force (or the angle) and
  the material, get the thinnest whole-line thickness and the length that do it with the strain under the limit times
  a margin, or `null` when no thickness up to eight lines can (then widen it, or allow a longer part). For the leaf,
  the fixed-guided beam, the compound and folded guides, the serpentine in a box, the notch and living hinges, and the
  constant-force mechanism.
- **`report(parts, printer, material)`** checks a mechanism's worth of flexures at once: each one's print findings,
  its strain at the travel or angle its pose gives it, whether a stop bounds it, and the worst of them named.

```js
import { size, ports, report, constantForce, flexureMaterial } from '@rulecad/flexures';
import plaRules from '@rulecad/rules/pla.json' with { type: 'json' };
import { resolve } from '@rulecad/variables';
import x1cRules from '@rulecad/rules/x1c.json' with { type: 'json' };

const r = plaRules.rules, pla = flexureMaterial({ modulus: r.modulus.value, strength: r.strength.value, density: r.density.value, name: 'PLA' }); // the kit's PLA, as at the top
const x1c = resolve({ uses: ['x1c'] }, { sets: { x1c: x1cRules } }).values.x1c; // the printer's rules, as plain values
const trigger = size.constantForce({ force: 4.5, stroke: 6, width: 8, material: pla }, x1c);  // { leaf: 105, thickness: 3.36, crank: 52.5, … }
const pin = ports('constantForce', trigger).pin.at;                                             // where the crank's pin goes
report([{ name: 'trigger', kind: 'constantForce', params: trigger, travel: 6, stop: 8 }], x1c, pla).ok;
```

Requirements belong in the design's variables, each with its rule and source, as the printer's and the material's do;
the sizing helpers read them from there.

### Displacement first

The strain in a beam depends on how far it bends against its length and thickness, not on how hard it's pushed, so a
compliant mechanism is sized by its travel (Howell; the BYU one-piece blaster, Lewis et al., PLOS ONE 2026): the
travel and the strain limit set the length for a thickness, and the force comes last, from the width, which doesn't
change the strain at all. `size.forTravel(kind, job, printer)` works that way round for the leaf, the fixed-guided
beam, the parallel, compound and folded guides and the serpentine. Give `force` (at full travel) or `energy` (N·mm)
to store. Leave `width` out and it takes the thinnest whole-line thickness at the shortest length that keeps the strain
under the limit times a margin, and makes it as wide (whole layers) as the force needs. Give `width` when the print
fixes it (a mechanism printed on its side is as wide as the print is tall), and the thickness sets the force instead:
the thinnest that reaches it, lengthened to give just that. The result says its `ratio`, travel over length: the same
ratio is the same strain at any size, so a design scales.

```js
import { size, flexureMaterial } from '@rulecad/flexures';
import { resolve } from '@rulecad/variables';
import x1cRules from '@rulecad/rules/x1c.json' with { type: 'json' };

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 }); // strain limit 1.25%
const x1c = resolve({ uses: ['x1c'] }, { sets: { x1c: x1cRules } }).values.x1c; // the printer's rules, as plain values
size.forTravel('parallelGuide', { travel: 12, energy: 50, width: 14, material: petg }, x1c);
// { length: 87.8, thickness: 2.1, width: 14, force: 8.33, energy: 50, strain: 0.0098, ratio: 0.137 }
```

### Shaped beams: tapers and rounds

A leaf, a fixed-guided beam and a parallel guide's leaves take three more parameters. `taper` (0 to 1) shapes the
beam's thickness to its bending moment: at 1 it is a uniform-strength beam, thick where it bends most and thin where it
bends least, so the strain is the same all along it. `least` is the thinnest it may get (the thinnest wall that
prints). `fillet` rounds the beam where it meets its block, at each end that's held, and `into` runs it on into the
block so they join. `thickness` is then the most it is.

A square inside corner, where a bar meets its block, concentrates the strain. On a printed part that corner is where
it yields and stays bent. A round of about the beam's thickness brings it back to beam theory's. A fully tapered beam
bends 1.7 times as far as a bar before it reaches the same strain, and stores 1.7 times the energy. `shapedBeamModel`
integrates the beam's own profile, rounds included, and `size.forTravel` takes a `shape` to size one.

```js
import { size, flexureMaterial } from '@rulecad/flexures';
import { resolve } from '@rulecad/variables';
import x1cRules from '@rulecad/rules/x1c.json' with { type: 'json' };

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 }); // strain limit 1.25%
const x1c = resolve({ uses: ['x1c'] }, { sets: { x1c: x1cRules } }).values.x1c; // the printer's rules, as plain values
size.forTravel('parallelGuide', { travel: 12, energy: 50, width: 14, material: petg, shape: { taper: 1, fillet: 2, least: 0.84 } }, x1c);
// 71 mm leaves, against 88 for bars
```

`flexureMaterial(rules)` makes the material from its rule set's `modulus` and `strength`: the strain it may see is its
strength over its modulus (where it starts to yield) over a safety factor (1.5). That ratio is the figure of merit for
flexures: PLA's is about 1.4%, PETG's 1.9%, nylon's higher. A flexure sized at a strain past it bends for good. A safety
factor under 1 is refused: it would allow more than the yield strain (and 0 would allow any strain at all).

## Lamina mechanisms

Working printed blasters and toys are one flat drawing printed on its side: every flexure bends within its layers,
everything that moves stands on the bed, and every clearance is a slot in the drawing. `lamina(spec)` (async) takes a
mechanism drawn that way and checks it as it will print and move:

- **The parts:** a `ground`, rigid `bodies`, and `joints`, each a flexure from one body (or the ground) to another, a
  generator's `kind` and `params` placed `at` a point and turned an `angle`, or your own `shape` with its `axis` or
  `pivot`. A leaf moves its body as the pseudo-rigid-body model says (a turn about a point 0.15 of its length from its
  root); a guide's shuttle moves along it, and drops as its model says. Every part is the print's `height`, which is
  also the flexures' width.
- **States and a sequence:** each state says how far the joints are moved; the `sequence` is the order they happen.
  Every step between two states is walked in steps of a quarter of a millimetre at most.
- **Followers:** a joint moved by contact (a latch, a sear) gives just as far as it must to clear what drives it,
  and springs back when that has passed. The joint being moved drives, and one standing still gives. Where a follower
  would have to give more than the push could make it (a face steeper than friction lets a push turn aside), the
  driver jams. A follower gives on from wherever its state puts it, on either side of rest (a pusher that runs on
  past rest, and can also be cammed back).
- **Rounds:** `round` rounds every inside corner of the ground and the bodies to that radius, so no thin arm meets its
  body at a square corner. A flexure given a `fillet` has every inside corner of its own rounded to it, wherever its
  parts meet.
- **Friction, the cautious way:** what must move is checked sticky (a ramp must still push a latch aside at 0.5),
  and what must hold is checked slippery (a catch must still hold at 0.1).

The findings, each with its code, the levels it is given at, and what to do when it fails or warns:

<!-- codes: lamina, written by node scripts/codes.mjs --write from codes.mjs; do not edit -->

| Code              | Levels                          | What it checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | What to do                                                                                                             |
| ----------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `lamina.across`   | pass, warn, fail                | Pushed across the plane (a hand's pull 15° off it), how far each body moves out of it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Hold it across the plane with a guide or a cap, or stiffen what holds it.                                              |
| `lamina.attached` | fail                            | Each flexure runs into its bodies, not just along an edge (an edge join prints as two pieces).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Run the flexure's ends into its bodies.                                                                                |
| `lamina.beams`    | pass, fail                      | Each flexure's strain all the way through, bending as far as it bends (large-deflection beams).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Thinner or longer flexures, or less travel.                                                                            |
| `lamina.bite`     | pass, fail                      | Which way the held load pushes the catch: from the physics' contact forces, normal only, against how each contact point moves as the catch lets go. Under `check.bite` (5°) into the catch, it holds by friction or its own spring alone, and a printed catch slips.                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Lean the catch's face further into it.                                                                                 |
| `lamina.body`     | pass, info, warn, fail, refused | Each body's strength, though the physics moves it as a rigid piece: its peak strain under what pushes on it, against the limit, and how far it bends against its spring's travel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Thicken the body where it bends, or tie its free arm back.                                                             |
| `lamina.bridge`   | pass, warn, fail, refused       | A bridge drawn over a body, in 3D: it has something to cross, and spans no more than the printer bridges.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Shorten the span, or give the bridge a body it belongs to (the ground or a body).                                      |
| `lamina.carried`  | pass, fail                      | A loose part (a disc) is held over and under, its middle over a bridge and a floor, loaded and all through the shot while it is in the frame.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Add bridges or a floor where it is not held.                                                                           |
| `lamina.coils`    | warn                            | A spiral spring's coils close up as it winds: a warning with their gap at rest, since the stop sweeps the bodies and not the coils.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Stop it before they touch, and check a wide turn with the beam solver.                                                 |
| `lamina.collide`  | pass, fail                      | Nothing runs into anything in any state or on the way; a step into a state a catch holds may settle on the catch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Move the parts apart, or change the states.                                                                            |
| `lamina.energy`   | info                            | What each state stores, and the forces.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Nothing to do: figures to read.                                                                                        |
| `lamina.fire`     | info, warn, fail                | Let go and stepped through time: each body's top speed, and the disc's exit speed and energy against a limit. A disc given less than `fire.least` (default a quarter) of what the springs stored fails. Each shot says where all of what was stored is as the disc leaves (the disc, its spin as well as its flight, the other parts, the springs, the parts still pressed into what they hit, the flexures' own motion, the simulation's damping, and the rest, lost in its steps and contacts; a rest below nothing is said as energy the simulation's steps gained, which no design does) and how much mass the simulation added to keep its steps stable; more than a tenth warns, since the speeds then read low. | Stiffer springs, a lighter disc, or less lost to the other parts.                                                      |
| `lamina.flood`    | info                            | The frame is flooded: solid all but the room the moving parts sweep, loose bits left out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Nothing to do: a note of what was flooded.                                                                             |
| `lamina.follow`   | fail                            | A follower would have to give past its limit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Change the driver's path or the follower's limit.                                                                      |
| `lamina.follows`  | refused                         | A follows entry names a joint that is not there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Name a joint of the mechanism.                                                                                         |
| `lamina.force`    | info, fail                      | The force a hand needs along each driven step, from the physics: a force curve. The travel is the joint's own, as the state sets it (mm along a slide, mm of a leaf's tip, degrees for a turn), with how far the hand moved along its straight line beside it. Over a hand's 50 N, it jams.                                                                                                                                                                                                                                                                                                                                                                                                                            | Softer springs or a longer lever, so the force stays under 50 N.                                                       |
| `lamina.frame`    | pass, warn, fail                | How the frame itself bends under what loads it (its springs' roots, what pushes on it), where it is held.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Say where the frame is held, over an area or a long strip, near what loads it; or turn it off with check.frame: false. |
| `lamina.free`     | pass, fail                      | At rest, everything clears what it is not joined to by the printer's gap, and each flexure touches only its two bodies, in one place each: else it prints fused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Move the parts apart by the printer's gap where the finding says.                                                      |
| `lamina.guide`    | pass, fail                      | A guide (a ridge in a groove, flanks at 45°) that holds a body across the plane: it names a body that passes through it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Name a body that runs in the guide, and place it where the body passes.                                                |
| `lamina.held`     | pass, fail                      | Let go of in a state a catch holds, the body stays, and the force the catch takes (the physics, with physics.friction or frictionless, so cautious).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | A deeper or steeper catch, or a stronger spring behind it.                                                             |
| `lamina.hold`     | refused                         | A holds entry names a joint or a part that is not there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Name a joint and a part of the mechanism.                                                                              |
| `lamina.holds`    | pass, info, fail                | A catch holds: the joint pushing back towards rest jams on it. It says the least friction it holds at, and how far the catch must move to let go. A catch that bites presses into what it holds as it is moved: what it holds is cammed back out of it first.                                                                                                                                                                                                                                                                                                                                                                                                                                                          | A steeper catch face, or more overlap.                                                                                 |
| `lamina.holes`    | pass, fail                      | Each fastener hole through a flooded frame is all frame: inside the outline, clear of the moving parts' room.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Move the hole into solid frame.                                                                                        |
| `lamina.home`     | pass, fail                      | At the end of the sequence, everything is back where it started.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Give the sequence the steps that bring each body home, or a spring that does.                                          |
| `lamina.input`    | refused                         | The mechanism is not given as { ground, bodies, joints, height, gap, material }, or a joint has no kind or shape.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Give it as the message says.                                                                                           |
| `lamina.jam`      | fail                            | A driver jams on a follower: it meets a face too steep to push aside.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | A gentler face, or less friction.                                                                                      |
| `lamina.joint`    | refused                         | A joint is given wrong: a kind it does not know, a body that is not there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Give the joint as the message says.                                                                                    |
| `lamina.limit`    | info                            | The strain limit is for a flexure bent and held: fatigue and creep are not modelled.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | For many cycles or a steady load, keep the strain well under the limit.                                                |
| `lamina.manifold` | refused                         | Lamina mechanisms need manifold-3d, version 4: its 2D geometry is what the checks trust.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | npm install manifold-3d@4 in the workspace.                                                                            |
| `lamina.model`    | info                            | A flexure whose strain is not from its own model: one that turns on a pin (its strain from the physics), or one of your own (not checked).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Nothing to do; give a kind the kit has to have it checked.                                                             |
| `lamina.module`   | refused                         | A module to place is not given as { ground, bodies, joints, ports }.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Give the module as the message says.                                                                                   |
| `lamina.peak`     | pass, info, fail                | Each flexure's real peak strain, by finite elements: the flexure and a band of each body it meets, laid on a grid of squares, held beyond the band at its root and pushed at its tip to the travel it reaches. A peak at a square inside corner fails: the strain there has no bound, and it is where a print yields. A spiral spring's hub, or a body turning about its own middle, is not a push along a line: it says so (info), and its strain is the model's.                                                                                                                                                                                                                                                     | Round the inside corner, or thin the flexure.                                                                          |
| `lamina.physics`  | info                            | Flexures with no centreline to solve as beams (a notch, a cartwheel, a shape of your own): how they behave comes from the kinematic model only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Nothing to do: a note of what the physics skipped.                                                                     |
| `lamina.pin`      | pass, warn, fail                | A pin printed in place: a post with no floor joining it to its body fails; the clearance round it against the printer's fit; how tall the carried body turns on it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Give the pin an under (its floor), and the printer's fit round it.                                                     |
| `lamina.printer`  | refused                         | The printer's figures given for the lamina are missing or wrong.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Give the printer's rule set (its line, layer, fit and gap).                                                            |
| `lamina.release`  | info                            | Where a body is let go of on the way (a latch letting go), and how far the hand had moved, with what force.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Nothing to do: figures to read.                                                                                        |
| `lamina.requires` | pass, fail                      | A driven step's force curve does what you asked: its peak, its click (the fall after the peak), its end.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Change the springs or the catch until the curve meets what you asked.                                                  |
| `lamina.rigid`    | warn                            | A rigid part has an arm narrower than check.rigid (3 mm) tied on at one end only: it bends under load.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Fill it in, or tie its other end back.                                                                                 |
| `lamina.room`     | pass, info, warn, fail          | In every frame, planned and as the physics moved it, the shot included, nothing that moves runs into the frame deeper than half the gap (a flexure where it is anchored aside). With the physics off, each flexure is checked in the planned frames, bent as the kinematic model draws it: what it runs into there is a warning, and a clear run is information, since that bend is an estimate.                                                                                                                                                                                                                                                                                                                       | Cut more room in the frame where the finding says.                                                                     |
| `lamina.seat`     | pass, info, fail                | Each curve's end flare and run on lie inside its body (a seat added where they would not); one hanging out of a frame drawn as it is fails.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Fill the body out there, or move the end in.                                                                           |
| `lamina.sequence` | pass, fail                      | Nothing runs into anything in any state or on the way through the sequence.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Move the parts apart, or change the states.                                                                            |
| `lamina.shape`    | refused                         | A shape is not a 2D shape, a prism standing on the bed, or a loop of [x, y], or a corner of it is not a finite number.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Give the shape as the message says.                                                                                    |
| `lamina.solver`   | warn, fail                      | A step of the physics the beam solver did not settle, even taken again in smaller steps, warns: the force and shapes there are its best try. Where a hold (`lamina.held`), a flexure's most strain (`lamina.beams`) or the start of the shot (`lamina.fire`) rests on such a step, it fails.                                                                                                                                                                                                                                                                                                                                                                                                                           | Smaller steps, or a stiffer design that settles.                                                                       |
| `lamina.state`    | refused                         | A state gives a joint something that is not a number, or names a joint that is not there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Give each joint in a state as mm or degrees.                                                                           |
| `lamina.stop`     | pass, fail                      | Something hard stops each flexure before its strain limit, scaled by its finite-element peak (swept from rest, so a stop that is jumped over does not count).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Add a stop before the limit.                                                                                           |
| `lamina.strain`   | pass, fail                      | Each flexure's strain at the most it is moved, against the limit, by beam theory.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Thinner or longer flexures, or less travel.                                                                            |
| `lamina.trip`     | info                            | Pulling the trigger lets the catch go: how far and how hard the finger pulled, against the force the catch held.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Nothing to do: figures to read.                                                                                        |

<!-- /codes -->

It returns the printed `parts` (`body`, the drawing extruded, after an optional `finish` for 3D work such as holes
through it, and any `loose` parts), the `findings`, the `energy` in each state, and `frames` along the sequence with
the flexures drawn bent, for an animation. A design that returns it is checked by `cad check`, and `cad animate`
plays its sequence. The plane's geometry is manifold-3d's (version 4): JSCAD's 2D booleans are not robust enough for
clearance checks a tenth of a millimetre fine.

The launcher's flat action is a worked example (examples/bench/projects/launcher/objects/flat.js): a pusher on a
two-leaf spring, a tab to cock it, and a trigger that is its own sear, with a catch that leans back so it holds
however slippery the plastic. examples/bench/projects/mechanisms has a key with a tactile click and a wave spring.

### As it would behave: the physics

The kinematic checks above move each joint the way its model says and look for collisions. `lamina` then solves the
mechanism as it would behave (`physics.mjs`): each flexure with a centreline (leaf, fixed-guided, guides, serpentine,
wave spring, pivot pair, shaped or not) becomes a chain of large-deflection beams (`beams.mjs`), each body a rigid
body. The bodies touch each other; a flexure touches the other flexures, its own folds, every body it doesn't join,
and the body it is rooted on past its root (frame in a spring's way near the root), but not yet the body at its far
end: a spring's arm that would press on the part it drives passes through it here, and only the kinematic checks
would see it. What sits against a flexure's root at rest, closer than half the gap, is the root, not a contact. A
hand works it through the sequence:
a joint the next state sets to a new value is driven there; one it keeps is held; one it drops, or one a catch holds
in the next state, is let go of, gradually, so the mechanism finds where it rests. The hand's force along each driven
step is the force curve; the frames are the solved shapes, each flexure's outline bent along its centreline.

- `kinematic: false` leaves how it moves to the physics alone, for contact that pushes a part either way (a cam).
- `requires: [{ step: 'rest>pressed', joint, peak: [least, most], click, end }]` checks a force curve: a key's feel.
- `free: { disc: { shape, mass } }` adds parts that aren't printed or joined (a disc): the physics only.
- `fixtures` are fixed shapes the physics sees but the print leaves out (another layer's walls). The frame check
  leaves out what pushes on them: they bear it, not this print's frame.
- `flood: { outline, keep, clear, least }` floods the frame: everything inside `outline` is solid except the room
  the moving parts sweep through the sequence (grown by `clear`, the print gap, or a sliding fit by part's name), and
  the spaces `keep` holds open. The bodies sweep where the kinematic model puts them; each flexure sweeps its real
  bends, the beam solver's, with every body held where it is meant to be at each frame (a folded spring doesn't bend
  as a smear from root to tip, and room cut for that shape leaves frame in its way). `lamina.room` then checks every
  frame, planned and as the physics moved it, the shot included. Slivers thinner than `least` and islands that would print loose are left out. A thin
  frame bends and spoils the mechanism; a flooded one is as stiff as its outline, and its pockets are the moving
  parts' stops and guides. Leave out the outline and it's everything the moving parts reach, a `wall` round it. Leave
  out `ground` too: each flexure's root gets a block behind the face it grows from, found from its root port. List
  as states everything the parts reach (a shot's overshoot too), and keep open what the mechanism doesn't sweep (a
  disc's way out, room for a finger). With `band`, the frame is a web: solid only that far round the moving parts'
  room, the kept spaces and the outline's edge, the rest rounded windows (none narrower than the band). `holes:
[{ at, diameter, wall }]` go through the frame for fasteners, each in a solid boss `wall` thick that no window opens
  into: snap pins holding a plate either side, should a frame ever need one. Each is checked to be all frame.
- `bridges: [{ shape, depth, gap }]` prints the frame over a moving part on the top layers: a barrel's roof over a
  stem, so it can't lift out of its channel. Every body that passes under one is cut down by `depth` (six layers) and
  `gap` (three layers), along all of it that ever passes under. Each bridge must stand on the frame both sides, span no
  more than the printer's `bridge`, and not cross a flexure. With `side: 'bottom'` it's a floor on the bottom layers
  (on the bed, so it spans nothing), and what slides over it has its underside arched up at 45° along the way it
  moves, clear of the floor all along: each layer overhangs the one below by no more than it rises, so it prints with
  no support. A floor and a bridge close a barrel on both faces; they need their own stretches of what passes them.
  With `body: 'slide'` it is that body's strap: from it, over or under another, to a post of its own standing in a slot
  there (a clevis), moving with it. With `strap: true` it is the frame's strap: from the frame to a post of the frame's
  (drawn as `ground`, or in a flooded frame as `flood.posts`) standing in a slot in what slides, so a pin in a slot guides it and the two straps, over and
  under, keep it in the plane. What passes a strap is cut back a gap all round it: flat under an upper strap (the
  pocket's floor is built up from the bed), and over a lower one with a ceiling that slants in from the pocket's walls
  at 45°, a layer in for each layer up, so no ledge hangs flat in the air beside the slot. Across the pocket that roof
  is no taller than the pocket is wide; an arch along a long travel would stand taller than the print.
- The frame is checked under the mechanism's own forces. What bears on it is what the flexures pull on it with at
  their roots (from the beams) and what pushes on it where things touch it: a tooth riding over a catch on the frame,
  a part pressed on a stop or sliding along a wall, friction included (the physics' contact forces). These load it as
  an elastic plate as tall as the print, held where a hand holds it (`grip`, or its back quarter). The hand's own push
  or pull on what it drives comes back to the frame there, where it is held, so it bends nothing. In each step the
  frame is loaded twice: at the step's end, and at the moment the most bears on it away from where it is held (a
  catch is pushed hardest part-way, as something rides over it). Each time, every gap to what moves, where it is at
  that moment, is checked again on the frame as it bends (loose parts too, a disc in its channel, carried along as the
  frame round it moves, so what counts is its channel closing on it). With a `fire`, the shot is loaded too, the disc
  where the shot has it then: at each blow on the frame (a disc pressing open the barrel it flies down, a pusher
  striking its stop), at its strongest, wherever that falls between the frames the shot keeps 0.3 ms apart (a blow
  can last a tenth of that), and at the shot's moment of most force on the frame and at its end. The physics follows
  each blow through every step of it, told apart by where it lands, so a disc squeezed between two walls is a blow on
  each, as is a part pressed into a pocket it fills, on each wall, and a contact that goes on at one place is cut
  where its push changes in kind (a pusher striking its stop and then resting on it is a blow and then a rest, and a
  part pressed ever harder on its stop and then struck into it a touch and then a blow), so a sharp blow is never
  averaged with a light touch before or after it; and a slide is cut every 3 mm it goes, so a disc running down a barrel's wall pushes where it is then, not all
  at the middle of its run. A blow loads the frame with its fair push: its impulse (how much it changes the striking
  part's momentum) over how long it lasted, which is about two thirds of its peak for a short blow and the steady push for a long one. Not
  the contact's peak: the contact is a stiff spring and the frame is solved as if the push were held, so the peak
  would load it with a force it is not under for long enough to bend to. Nor does a blow bend the frame with more
  energy than the shot stores (the springs drawn, and anything pressed in at the start), as no part can strike it with
  more: where the blows of a moment, held as steady pushes, would put more than that into the frame (a frame held far
  from where it is struck, or soft between), their bending is scaled down, in the shape the plate takes under them,
  until it stores that energy, and the finding says by how much (`kept`: the energy, and what the pushes held would
  have put in, in mJ); the springs' pull at that moment bends it as before. The frame's own mass, which a blow far
  shorter than its swing has to move first, is not counted, so the check stays on the safe side. Each part's hardest
  blow at each place, each way it pushes (to a quarter turn), is a moment of its own; the others bear with whatever moment they are in progress at. A frame
  that closes onto what moves, prongs either side of a channel pulled together or a catch's arm pushed onto what
  passes it, fails. A piece of the frame the plate does not join to where it is held (a post standing apart, held by
  straps over and under it) is left out: neither what pushes on it nor a spring rooted on it loads the plate, and the
  finding names such springs (`untied`), as does the warning that the frame is not held. So is a push on a fixture
  (nearer a fixture's outline than the printed frame's), however near the frame it is, and the finding names what
  pushes there (`fixtures`). A part that touches the frame in more than one place, or pushes on it more than one way
  (a wedge pressed between two faces), in a step as in the shot, pushes on each face where it bears there, not with the
  sum of them, which all but cancels, at their middle, which can fall between the faces. The finding names each face's
  push on its own ("on one face of the frame"): two pushes are one face's when they push the same way, within an
  eighth of a turn, and bear in line across that way, within 1 mm. So the two faces of a V-notch, pushed more than an
  eighth of a turn apart, are two pushes. A spring rooted, or a push
  landing, where there is no frame is put on the nearest frame: the finding names each with how far it was moved
  (`moved`), and one moved further than two of the plate's cells warns, as how the frame bends there is a guess (root
  the flexure in the frame; draw the frame out to where the push bears, or give the part it bears on as a fixture). A
  spring rooted in its flexure's own base block (a guide's), where that block sits on the frame, bears on the frame
  through the block and is not counted as moved; nor is a flexure's push, which the physics measures at the middle of
  its beam, by more than half the touching beam's thickness (a tapered flexure's beam is thinner there than at its
  ends). A frame held only at a spot, under a tenth of its longest side across (a `grip` that only clips a corner of
  it), turns about it under load, so how far it bends is not to be trusted: it warns (`held`, how far across the hold
  is). A long, thin hold (a strip down the back wall) holds the plate from turning in its plane as well as an area
  does. A bend larger than the frame itself (`size`, its longest side) is no bend of a printed frame, and warns too
  (`unbelievable`): it is held too little, or too far from what loads it. The
  `lamina.frame` finding says when (the step, and how far through it, or how long into the shot) and what loaded the
  frame then, and how hard: for a blow, its impulse, how long it lasted and its peak. `check.frame: false` turns it
  off.
- Every moving body is pushed across the plane, at its farthest point from what holds it, by the hand's pull 15° off
  the plane (`check.side` to set it). Where several of its corners are as far (within 0.01 mm), it is pushed at each in
  turn and the worst is what the finding gives, so the figure does not depend on where the outline begins. A
  lamina's flexures are stiff bending across the plane but soft twisting, so a body on long thin arms tips out of it. The
  body or the flexures holding it, whichever moves further: over the print gap it warns, over 1 mm it fails. Bridges hold
  a body from lifting, floors from dropping, guides both ways, each only once the body has moved across its play (the
  print gap, or the bridge's own): held rigidly, a printed part looked held where it wobbles. `check.across: false` turns
  it off.
- A loose part lying in the plane (a disc) needs holding on both faces wherever it goes in the frame: `lamina.carried`
  fails it where its middle isn't over a bridge (`bridges`) and over a floor (a bridge with `side: 'bottom'`), loaded
  or during the shot, until it leaves the frame.
- `guides: [{ body, shape, depth }]` trap a sliding body across the plane: where it passes through `shape`, a ridge
  on its sides with 45° flanks (`depth`, centred on the print's height) runs in a matching groove in the frame's wall.
  Both are drawn out from the same faces by the same amount at each height, so the gap stays the gap, and each flank
  prints without support. The out-of-plane check counts a guided stretch as held both ways.
- Every rigid part is checked for free ends (`lamina.rigid`): an arm narrower than `check.rigid` (3 mm) tied on at one
  end only bends under load, so it's a warning. A thin piece counts as an arm if it is as big as a square `check.rigid`
  across, or if it is slender: it reaches out of the thick of the part at least half of `check.rigid`, and more than
  twice its width, which is its area over that reach (a hook lip 1 mm thick and 8 mm long, or 0.6 mm and 3 mm; a point
  sharper than about 45°). A nib, short every way, a stout point (one of 60° reaches 1.5 times its width) and the
  sliver rounding leaves at a square corner are not. Whether such a lip snaps under what pushes on it is
  `lamina.body`'s.
- The physics moves each body as one rigid piece, so on its own it can't see a catch's hook lip, a trigger or a handle
  bend or snap. Each body is therefore checked as an elastic plate as tall as the print (`lamina.body`), held where its
  flexures meet it and round the pins it turns on, and loaded by what touches it (the physics' contact forces,
  friction included) and by the hand where it takes it. In each step it is loaded at the moment the most pushes on it.
  The finding gives the peak strain, where it is, and when and with what it was loaded: over the material's limit it
  fails (it bends past where it yields, and can snap there). It also gives how far the body bends against how far the
  spring that drives it moves then ('it bends 0.04 mm, 40% as much as the spring that drives it moves'): more than a
  quarter of it, and more than 0.05 mm, warns, as the body is then a spring of its own. What its own flexures pull on
  it with is taken where it is held, so the strain of the body right at a flexure's root is the flexure's check
  (`lamina.peak`), not this one. A piece of a body that stands apart in the plane (a pin joined to it only by a strap
  over it) is left out, with what pushes on it: the plate can't carry it. The plate's grid is sized by the whole body, so
  where a member is too thin for it to read closely (a thin lip on a large body), the strain there is read again on a
  finer grid over a window round the member and the pushes near it, the body held where the window cuts it, and the
  larger reading counts. A design that fires (`fire`) is checked in the shot as well, where a fired part strikes its
  stops and the forces are largest: at the moment the most strikes each body, at the moment each thing that strikes it
  does so hardest (read between the shot's frames too, as a blow is shorter than the time between two), and at the
  shot's end. There only what strikes the body loads it (the finger on a trigger is checked in the steps before), and
  the body's own mass pushes back as the blow stops it and turns it, so a blow is borne by its weight in motion rather
  than where it is held (a flexure is far too slow to take up a blow); a body on a guide (`parallelGuide`,
  `compoundGuide`, `foldedGuide`) and on no pin is kept from turning by the guide, which bears the blow's turn. The
  strain within a millimetre of where a blow lands is not read (the plate takes the blow on one point, where a real one
  spreads over the faces that meet: a dent at most), nor is how far it bends set against its spring's travel. The
  finding then says 'in the shot from drawn, 2.5 ms after it lets go'. With the physics off (`physics: false`) each
  body says its strength isn't checked.
  The plates are kept between builds by the bodies' outlines and what loads them. `check.body: false` turns it off.
- `physics: false` leaves the physics out, for speed: what it would say (the force curves, holds, the shot, the bodies'
  strength, the frame under load, the room as the flexures really bend) is not checked. Of those, only the flexures'
  room is looked at, bent as the kinematic model draws them (`lamina.room`, a warning at most). Check a design with the
  physics on before printing it.
- At each step the beam solver takes at most `physics.iterations` (80) Newton iterations. A step that doesn't settle in
  them is taken again in 2, 4 and 8 smaller steps; one that still doesn't is kept as it was and warns (`lamina.solver`).
  More `physics.steps` usually settles it.
- `physics: { friction }` adds friction to every contact (Coulomb, μ, smoothed over a hundredth of a mm): each point
  touching a body at the start of a step is anchored there, and sliding from it costs μ times the push it touched with.
  A trigger then pulls against what its sear's face drags, and a catch holds on friction as well as its shape. The
  shot is solved without it.
- `grips: { joint: [x, y] }` says where a hand takes a joint's body to drive it (a trigger's blade, where the finger
  pulls), so its force curve is the finger's. Default: the body's centre.
- A catch that holds tells the force it takes (`lamina.held`: the flexures' pull on what it holds). A step that lets a
  body go (`lamina.release`) and leads into the state a shot fires `from`, with no `hold`, trips the shot: it fires
  from the step before, the finger going on where it was going, so the pull, the let-go and the shot are one sequence
  (`lamina.trip`: how far and how hard the finger pulled, against what the catch held; the disc's time to leave is
  then the lock time).
- `fire: { from, disc, hold, most, least }` lets go from a state, with a finger keeping `hold`'s joints where it says, and
  steps through time (masses from the material's `density`; explicit steps short enough that a sound wave doesn't
  cross the shortest beam element in one, with whatever mass Gershgorin's bound still asks for added to the lightest
  flexure nodes): the speeds, and the disc's exit speed and energy, taken when it last parts from everything. A shot
  that starts with the disc pressed into the drawn pusher fails: it would be thrown with energy the spring never
  stored. `seat: [dx, dy]` lays a loose part where it would rest before the shot, moved that way until it just touches
  what pushes it (a disc dropped in its slot slides back on to the nose): left a gap, it is struck and bounces off
  early, which no real loading does.
- `physics: false` turns it off.

The slow stages are kept between builds when a store is given, `laminaCache({ get, put, salt })` (cad gives one,
in the workspace's `.cache/stages/`): the physics (over a third of the in-line launcher's cold build, most of it
the shot), a flooded frame's probe
(the mechanism solved once more without the frame, for the room it needs), the kinematics (the sequence walked,
each state, the latches, the strain and stops) and the frame's finite elements. Each is keyed by what it is made
from (the mechanism in the plane: parts, joints, states, sequence, holds, material, height, the checks' settings;
nothing of the straps, guides or finish, and for the kinematics nothing of the physics) and by `salt`, which is
this library's own code, so a change to a strap, a check after them or a rule's words finds them at once, and any
change to what they were made from runs them again. What a stage keeps is JSON (its findings, and what the later
stages read of it, typed arrays as arrays), and a build gets the same copy whether it came from the store or was
just made. `LAMINA_TIMES=1` prints each stage's time. Inside, `lamina()` is a pipeline of named stages, each a
function of one mechanism object that the stages hand on and add to (`mechanism.mjs` lists them and the module each
lives in); they are the package's own, not names a design may rely on.

The beam solver stands on its own too: `beamSystem({ bodies, beams })`, `equilibrium(sys, { held, loads })`
(Newton's method on the energy; a held unknown reports the force to hold it). It agrees with beam theory at small
deflections, with the elastica to 0.1% at large ones, with a parallel guide's stiffness and drop, and buckles a
column at the Euler load. Each step's solve is kept to the matrix's band: each beam's nodes are numbered in turn along
it, so among them the stiffness is 5 wide, and the moving bodies (which hold the ends of many beams) are solved apart,
with any node a contact ties to another far along. A shuttle on eight leaves, 939 unknowns, takes 0.4 s rather than
1.3 s. `equilibrium` reports the `band` it solved and how many unknowns it set apart (`border`). `energyOf` keeps the
stiffness as its entries that aren't zero: `hessian.get(i, j)`, `hessian.add(i, j, v)` and `hessian.dense()`, and
`hessian[i * n + j]` still reads and adds to an entry as when it was a dense array.

### Modules

`place(module, { name, at, angle })` turns and moves a sub-mechanism (its ground, bodies, joints, followers, states
and named `ports`) and prefixes its names; `combine(placed, extra)` joins placed modules into one lamina spec. The
push-push latch is built from a plunger module and a track module placed at the plunger's pin port.

### More flexures

- **`pivotPair`:** two leaves on lines that meet at a point, so what they hold turns about that point though nothing
  is there: stiff along the leaves, soft turning. A point beyond the tips bends each leaf into an S, (t/2)(6d + 4L) / L²
  strain a radian, d the tips' distance from the point: long leaves, tips near the point.
- **`waveSpring`:** legs across joined by round U-bends, the thickness grading smoothly to the bends'. Squashed along
  its stack it stacks solid when its legs meet: its own stop, which the physics sees.

### Springs that turn, and hinges that bend further

- **The spiral, not the helix.** A helical torsion spring is the wrong answer on a filament printer: lying on its side
  every coil needs support under it, and standing, its coils bend across the layers' bonds, where a print is weakest.
  `spiralSpring` is the flat alternative: a strip wound round a hub, bending within its layers. With the hub on a shaft
  (its centre held) the strip bends a little more on one side than the other; the model works that out (Castigliano
  on the strip as drawn) and agrees with the beam solver within 1%. Its coils need a gap of at least the printer's at
  rest (`gap`, measured on the outline, about pitch less 1.5 × thickness by the thickened ends). Each end is
  thickened over a quarter turn, so it takes 1.25 turns or more: with fewer, the two thickened ends lie side by side; as it winds they crowd to one side, so check a wide turn with the solver. In
  the beam solver, 3 turns of 0.84 mm at a 2.5 mm pitch closed their narrowest gap from 1.24 mm to 0.83 mm at 1.2 rad.
- **Hinges by their notch.** The circular notch (`notchHinge`) bends at one thin point. The corner-filleted hinge
  (`filletHinge`) bends along a flat, so with a 4 mm flat it turns four times as far at the same strain as a circular
  notch as deep. The hyperbolic hinge (`hyperbolicHinge`) is the other end: stiff and precise. The elliptical hinge
  sits between.
- **A link on two pins, with no pins.** `pinnedLeaf` is a stiff link with a short flexural pivot at each end (Howell's
  small-length flexural pivots), for a linkage's links: it carries load along itself, which a plain leaf would buckle
  under.
- **A twist about an axis.** `splitTube` twists about its axis about a hundred times more easily than the same tube
  closed. It prints only standing, and then its twist shears the wall along the layers: test it, or allow it less
  than the strain limit says. The LET joint is the flat alternative.

### Pivots that keep their axis, a joint that rolls, and a stage that turns

- **The butterfly pivot.** One pair of blades whose lines meet on an axis turns about that axis only roughly: as it
  turns, the axis drifts. `butterflyPivot` puts four such pairs in series (Henein, Spanoudakis, Droz, Myklebust and
  Onillon 2003): every blade alike, so each pair turns a quarter of the way, and laid out so each pair's drift runs
  against the next's. With blades 15 mm long and 0.84 mm thick, turned 10°, the beam solver puts its axis 0.013 mm
  from where it started, against 0.28 mm for one pair turned as far. The model reproduces the paper's titanium pivot:
  its stiffness within 5% and its blade stress within 2%. The base sits inside the frame with two screw holes; the
  output's arm leaves through the frame's opening.
- **The cross-axis pivot, printed flat.** A cross-axis flexural pivot's two leaves cross each other in different
  planes, so printed flat one of them hangs in the air. The `cartwheel` is the flat answer: its leaves cross in the
  same plane and join where they cross.
- **The rolling-contact joint.** `rollingJoint` is two rollers that roll on each other, held by thin bands wrapped in
  an S, one band each way (a CORE: Cannon, Lusk and Howell 2005). A band printed straight bends to the roller's
  radius wherever it lies, so its strain is t / 2ρ however far the joint turns, with no notch to concentrate it: 0.4 mm
  bands on 12 mm rollers see 1.64%. It has no spring of its own. The bands cross between the rollers at different
  heights, so the joint prints as four parts: two rollers alike, standing, and two bands flat on the bed. Each band ends
  in a bead that slides down a pocket in a roller from the top. The pockets are open at the top: the part the joint
  mounts in, or tape, keeps the beads in. On 12 mm rollers it turns 132° either way before a roller meets the other's
  lug.
- **A stage that turns.** `xyThetaStage` stands a cartwheel on the XY stage, for x, y and a turn about z in one flat
  piece. A z axis would need leaves lying one over another, which cannot print flat without support. Pushed at the
  hub, the guides also turn a little under the push's moment, so the hub is about 18% softer along x than one guide;
  the model includes it and agrees with the beam solver within 1%. Give `xyThetaStageModel(p, material, { travel:
[x, y, turn] })` the travel the design asks (mm along x and y, degrees about z) and `flexure.strain` passes, warns or
  fails it; with none, it warns that the strain is not checked.
- **A straight stage.** The parallel guide (`parallelGuide`), and the compound guide that cancels its drop, are the
  straight stages: a cross-spring stage adds nothing to them.

### Shaped by the solver: curves

A `curve` flexure is a spline through a few points, its thickness easing from point to point. It has no straight runs
and no corners. `start` and `end` set the directions it leaves its root and meets its tip, held for a short lead so it
meets each block square. `mirror` adds its mirror image across a line, so two arms either side of an axis pull
together and their sideways pulls cancel. A curve has no formula, so its model is the beam solver's: its stiffness,
its strain and energy at a travel, and the travel a strain allows, large deflections and all.

`shapeCurve(job)` finds the curve for a job. Its ends stay fixed: where it grows from and what it moves. It gets a box
of room, a travel, an energy to store there, and a range of thicknesses. CMA-ES then moves every point and thickness
until the beam solver says it stores the energy with the least peak strain, inside its room. No bend may be tighter
than `bend` thicknesses (default 2), where a curved beam's inside fibre takes much more than beam theory says. No two
parts of it may come within `apart` of each other (default 1 mm), at rest or fully moved: nearer, they may print fused
and slap together when it fires. Each end leaves its block square for `lead`, and flares into it in a true round
(`fillet`). That round is drawn for a face square to the end, so in a lamina each body a curve ends on gets that face: a
seat, a block square to the end as wide as the flare and a margin, running in past the run on, rounded into the body.
Where the body is already there it disappears into it. Where the end is oblique to the body's edge, or near it, the seat
stands out of it as a shoulder, and `lamina.seat` says so. A flooded frame builds its own block at each root; those
ends are only checked. The lamina also checks that a curve keeps the print gap from itself. Give `width`
as a range and it is solved at the widest, then printed as tall as the energy needs: force goes with height, strain
doesn't.

With `moves: 'turn'` and `about: [x, y]`, its tip turns `travel` degrees about that point, as a lever on a hinge there
would, and its force is the moment: a spring that is a hinge, shaped to put the hinge where you want it.

A plain `leaf` joint takes `gamma`, where along it its tip turns about (from the tip, as a share of its length): 0.85,
Howell's, for a leaf pushed at its tip; ½ for one turned by a moment, which bends round evenly about its middle. The
launcher's sear hangs on such a leaf, on the line its catch is pushed along: the spring's pull is the leaf's tension,
and a trigger blade turns it.

Give it `onRound` to watch it work: after each round it's told every shape tried, and the best so far (its path,
thickness, drawn-back shape, strain and energy), and returning true stops the search. `@rulecad/cad`'s `liveShape`
serves a page that draws them as they come, with a stop button.

Free-form points wander into tangles, so start it from a shape of the right kind. `meander({ root, tip, legs, lo, hi })`
folds an arm into its room as legs joined by round bends. Each arm must be long enough to spread the travel's strain
(for a 12 mm stroke at 1%, 14 cm or more of a three-line arm), and a meander is how that length fits. From there the
shaping moves everything. The launcher's in-line action (`launcher/inline`) is shaped this way, from five legs.
The search below takes about seven minutes on a laptop (432 s): give it `onRound` to watch it.

<!-- slow: its search takes about seven minutes -->

```js
import { meander, shapeCurve, flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 }); // strain limit 1.25%
const job = { root: [44, 35], tip: [0, 5], start: 270, end: -90, region: { lo: [-18, 5.6], hi: [46, 35] }, gap: 0.3,
  thickness: [1.26, 4], moves: 'x', travel: -12, energy: 50, mirror: 0, width: [10, 20], margin: 0.8,
  guess: meander({ root: [44, 35], tip: [0, 5], legs: 5, lo: 7.5, hi: 33 }) };
const r = shapeCurve({ ...job, material: petg });
// r.params: the curve, ready for a lamina joint ({ kind: 'curve', params: r.params }); r.width, r.energy, r.strain
```

A job it cannot search is refused before any search, by name (`curve.job`): an end that is not a point, a room whose
top is below its bottom, a thickness or width range the wrong way round, a travel of 0, no energy, a margin over 1, or a
material without its modulus and strain limit.

## Joints that aren't flexures

`pinJoint` prints a pin, a ring with an arm and a cap as one piece, the ring a clearance from the pin and a support
gap off the base and under the cap, so it breaks free with a twist and turns with a little play. It is the joint to
compare the flexures against, and the one to use where a part must turn further than any flexure lets it (the
constant-force mechanism's crank). `pinJointCheck(joint, printer)` says whether the clearance meets the printer's fit
and the gaps its support gap, and how far the ring can rock. `snapPin` and `snapSocket` join two printed parts with a
click: a barbed peg split down the middle, each half a snap hook, pushed into a hole; `snapPinModel` gives the
forces, and the barb's back angle decides whether it holds for good (90) or can be pulled apart (45, the default,
which also prints standing with no overhang).

**Where snap pins live.** A snap pin's job is to hold two parts together, so `snapPin`, `snapSocket` and
`snapPinModel` moved to [`@rulecad/fixings`](https://github.com/JoniBach/rulecad/tree/main/packages/fixings), with the
snap-hook sums they need written there. This package passes the same three functions on, so `v.flexures.snapPin`
draws the very pin fixings draws: its slot ends 1 mm above the foot unless one is given, so solid plastic joins the
halves, each half is reckoned from there to the barb, and a slot that would run into the foot is refused. `snapPin` only
draws it: `snapPinModel` (or fixings' `pinModel`, by name) checks its halves' strain, and in a rulecad design `cad
check` holds each pin drawn with `v.flexures.snapPin` to the same limit as a named one. Use fixings for a new design: there a snap
pin is also named (`snap pin 4x6`), its socket takes its clearance from the printer's `snap_clearance`, its mass and
its push-in and pull-out forces are reported, an assembly's fit can name it, and the holds coupon
(which `npx cad coupons` adds to your workspace) measures its socket and barb. Everything whose bending is
its job stays here: `snapHook`, the ratchets, `pinJoint` printed in place, and the travel and angle stops. The annular
snap, a lid that clicks on to a round box (issue 76), holds two parts together too, so it was built in fixings
(`annularSnapModel`, `annularBead`, `annularGroove`) and is not passed on here.

In a lamina, a curve joint given a `pin` turns on a pin printed in place instead of bending about its own middle:
`{ kind: 'curve', params, from: 'slide', to: 'pawl', pin: { d: 3, at: [x, y], under } }`. The post stands on the
`from` body and the `to` body has a hole round it, the printer's fit (`printer.fit`, or `clearance`) wider. In 3D the
post stands on a floor (`under`, a 2D shape from the post to its body, `base` thick, six layers by default) and is
capped by a cone flaring out at 45° by `lip` (1 mm). The carried body is cut back a support gap (`lift`) over the
floor wherever it ever passes over it and under the cap. The pin carries the load: in the physics it is a stiff tie
between the two bodies at the pin's centre, free to turn. The curve only springs the turn (a pawl's bias), so its
strain comes from the physics rather than its own model. `lamina.pin` fails a post with no floor joining it to its
body, and reports how tall the carried body turns on it. Across the plane, the cap and the floor hold the carried
body to the post's body after their lift.

## Lattices: a block that springs

A block of honeycomb cells between two solid plates is a soft spring: pressed, its slanted walls bend, so it gives
many times more than solid plastic would. Lean the slanted walls inwards (a re-entrant, or auxetic, honeycomb) and the
block's sides draw in when it is pressed instead of bulging out, and its walls see less strain for the same travel.

```js
import { latticeCell, latticeBlock, latticeBlockModel, flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 }); // strain limit 1.25%
const block = { slant: 10, upright: 15, angle: -20, thickness: 0.84, depth: 6, across: 2, rows: 4, plate: 3 };
const m = latticeBlockModel(block, petg);
m.stiffness;              // 5.09 N/mm: 5 N presses it 0.98 mm
m.travel(petg.strainLimit); // 2.03 mm before the walls reach PETG's limit: 2.06 times the travel at 5 N
m.buckling.force;         // 30.3 N: past it the walls buckle and the block softens sharply
m.poisson;                // -0.45: its sides draw in
m.grams;                  // 3.72
latticeBlock(block);      // the shape: 38.4 x 52.3 x 6 mm, every inside corner rounded
latticeBlockModel({ ...block, travel: 0.98 }, petg, { printer: { line: 0.42, layer: 0.2 } }).findings; // lines, openings, layers, wall thickness, strain, buckling
```

The cell is drawn in the bed's plane: upright walls of length h along y, slanted walls of length l at an angle θ to
x (below 0 for re-entrant), every wall t thick and b deep (its height off the bed). Printed on its face, every wall
bends within its layers. `across` counts whole cells along x (the rows between have half cells at the sides), `rows`
the cell rows from plate to plate; each plate cuts its row's uprights at their middles.

`latticeCell(cell, material)` gives the cell's own properties, from the slanted walls' bending (Gibson and Ashby):

| Property                                    | Formula                                                                                                                                                                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Density against solid                       | (t/l)(h/l + 2) / (2 cos θ (h/l + sin θ))                                                                                                                                                                                                    |
| Young's modulus along x, E1                 | E (t/l)³ cos θ / ((h/l + sin θ) sin² θ)                                                                                                                                                                                                     |
| Young's modulus along y, E2                 | E (t/l)³ (h/l + sin θ) / cos³ θ                                                                                                                                                                                                             |
| Poisson's ratio, pulled along x, ν12        | cos² θ / ((h/l + sin θ) sin θ)                                                                                                                                                                                                              |
| Poisson's ratio, pulled along y, ν21        | (h/l + sin θ) sin θ / cos² θ                                                                                                                                                                                                                |
| Shear modulus, G12                          | E (t/l)³ (h/l + sin θ) / ((h/l)² (1 + 2h/l) cos θ)                                                                                                                                                                                          |
| A wall's peak strain for a strain ε along x | 3 (t/l) cos θ / abs(sin θ) × ε                                                                                                                                                                                                              |
| A wall's peak strain for a strain ε along y | 3 (t/l)(h/l + sin θ) / cos θ × ε                                                                                                                                                                                                            |
| Stress along y at which the uprights buckle | E n² π² (t/l)³ / (24 (h/l)² cos θ), n = 0.686                                                                                                                                                                                               |
| The narrowest opening, `gap` (geometry)     | the least of 2 l cos θ - t (between the uprights) and cos θ (h + 2 l sin θ) - t (straight across between two opposite slanted walls); re-entrant, the least of 2 l cos θ - t and h + 2 l sin θ - t / cos θ (up y between its inward points) |

A regular honeycomb (h = l, θ = 30°) has E1 = E2 = 2.31 E (t/l)³ and ν = 1; its buckling stress is 0.22 E (t/l)³.
The formulas leave out the walls' stretching, so they hold while the walls are thin (t / l under about 0.25), and the
end-fixity factor n = 0.686 is that of a regular cell, an estimate for others. Past a quarter, `latticeCell`'s
`findings` and the block model's warn (`lattice.slender`): use `latticeBlockModel` below, which counts the walls'
stretching, and test a printed block.

`latticeBlockModel(block, material)` solves the whole block as a frame of beams in `@rulecad/fea`: each wall a beam
on its centreline, joined rigidly where walls meet, the bottom plate held and the top plate pressed straight down. It
gives the stiffness, the most strain any wall sees at a travel (bending and stretch together), the force and travel
at which the walls first buckle (each wall cut in four for that), the sides' strain at mid-height over the press's,
the size, the volume and the grams. `estimate` is E2 over the block's face, b W / H, for comparison:

- With `ends: 'sliding'` (pressed between smooth plates that let the walls' ends slide across), a wide block of thin
  walls comes to Gibson and Ashby's figures: 32 cells across with t / l = 0.033, the frame's stiffness is within 2.5%
  of the estimate (the half cells at the sides take the rest) and its Poisson's ratio and wall strain within 1%. Its
  buckling force is theirs to 3%.
- With `ends: 'bonded'` (the default, as the plates print with the cells), the plates stop the cells spreading, so a
  short, wide block is much stiffer than the estimate: a honeycomb 8 cells wide and 2 rows tall is 4.9 times it. A
  tall, narrow one is a little softer, as its free sides count for more.

`latticeBlockModel`'s `findings` check that the walls are whole printed lines (`lattice.lines`), each cell's narrowest opening is at
least two lines so its walls print apart (`lattice.gap`), the depth is whole layers (`lattice.layers`), the cells lie
in the bed's plane (`lattice.direction`), the walls' strain at the travel is within the material's limit
(`lattice.strain`) and the travel is short of buckling (`lattice.buckle`). A cell whose walls would cross, fill it, or
lean too little or too far is refused by name (`lattice.cross`, `lattice.thick`, `lattice.angle`).

The print checks come with a printer, `{ printer }` as the model's third argument; the strain and buckling checks
always. The same goes for the sheet's and the four-bars' models below. `latticeFindings`, `kirigamiFindings`,
`tubeFourBarFindings` and `coneFourBarFindings` give the same findings from a model already made, and stay for one
release: they are deprecated.

PETG's strain limit keeps a lattice's travel short: the block above, 52 mm tall, gives 2 mm. A plain honeycomb of the
same walls gives less, as its walls bend more for a press. A softer, longer spring wants thinner walls against longer
cells, more rows, or a material that bends further (TPU).

The bench has this block as `flexures/lattice` (`npx cad check flexures/lattice`).

## Kirigami: rotating squares

A sheet cut by slots into squares, each joined to its four neighbours by a narrow neck at one corner, is a
stretchable panel. Pulled by two opposite sides, its squares turn, alternately one way and the other, and the sheet
grows both ways at once: a Poisson's ratio of -1 (Grima and Evans). It is also far softer in its plane than the plate
it was cut from. The same cell tiled is the chiral lattice of rotating squares.

```js
import { rotatingSquares, rotatingSquaresModel, neckHingeModel, flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 }); // strain limit 1.25%
const sheet = { pitch: 10, neck: 0.84, slot: 1.68, depth: 2, across: 6, rows: 6 };
const m = rotatingSquaresModel(sheet, petg);
m.E;            // 7.47 MPa in its plane, 242 times softer than PETG
m.stiffness;    // 12.44 N/mm pulled by its sides
m.limit;        // { stretch: 0.93 mm, turn: 2.40° at each neck, force: 12.0 N, sheet: 1.54% }
m.grams;        // 6.64
rotatingSquares(sheet); // the shape: 60 x 60 x 2 mm, one piece
rotatingSquaresModel({ ...sheet, stretch: 0.4 }, petg, { printer: { line: 0.42, layer: 0.2 } }).findings; // necks, slots, layers, strain
```

Through every vertex of the square grid runs one slot, along x and along y in turn, `slot` wide with round ends. Each
stops a neck short of the slots either side, so every neck has a slot's round end (radius r, half the slot) on one
side and another slot's straight side on the other: a one-sided notch hinge, `neck` (w) wide at its narrowest and
`depth` (b) deep. Printed flat, every neck bends within its layers.

`neckHingeModel` gives a neck's stiffness and its peak strain for a turn. Both come from the kit's own plane-stress
finite elements (`@rulecad/fea`), tabulated for r / w from 0.5 to 6, the round end's cells taking the share of them
that is solid: the stiffness on 25 cells across the neck, where it has settled, and the peak strain on 40, as it
settles more slowly (25 cells read it 1% to 2.6% low). `neckFE(rho, h)` solves one neck and gives any row again:
`neckFE(rho)` for the stiffness, `neckFE(rho, 0.025)` for the strain.

| r / w | Stiffness over E b w² | Peak strain per radian |
| ----- | --------------------- | ---------------------- |
| 0.5   | 0.04944               | 0.411                  |
| 1     | 0.04088               | 0.299                  |
| 2     | 0.03159               | 0.214                  |
| 4     | 0.02347               | 0.154                  |
| 6     | 0.01952               | 0.126                  |

The thin-neck formula, 2 E b w^2.5 / (9π √(2r)) (Paros and Weisbord's, a one-sided notch taken as a two-sided one of
twice the radius), gives the same trend but a stiffer neck: 1.22 times at r / w = 1, 1.05 times at 6. It leaves out
the squares' give round the neck's roots. The peak strain is on the round side: 1.28 times the straight side's at
r / w = 1.

The sheet's model, for squares of pitch a:

| Quantity                                                                | Formula                                            |
| ----------------------------------------------------------------------- | -------------------------------------------------- |
| Each neck's place on its square's side, from a corner (geometry)        | d = r + w / 2                                      |
| The square through a square's four necks: side, turn at rest            | s = √((a - d)² + d²), α0 = atan(d / (a - d))       |
| The sheet's width across n squares, at a turn α                         | X = n s (cos α + sin α)                            |
| Each neck's turn                                                        | 2 (α - α0): neighbours turn opposite ways          |
| In-plane modulus at rest (energy of the necks; Grima and Evans's model) | E = 8 K / (s² b (1 - sin 2α0)), ν = -1             |
| The pull across the sheet (N necks of stiffness K)                      | F = (dU / dα) / (dX / dα), U = N ½ K (2 (α - α0))² |

The formula for E is worked here from the necks' energy over a cell of four squares (eight necks); Grima and Evans
give the rigid squares' Poisson's ratio of -1. Large turns are counted in the pull. The squares are taken as rigid (an
estimate: their own bending is left out, beyond what the neck's finite elements count round its roots).

`rotatingSquaresModel`'s `findings` check that the necks are whole printed lines (`kirigami.neck`), the slots at least two lines wide
(`kirigami.slot`), the thickness whole layers (`kirigami.layers`), the squares in the bed's plane
(`kirigami.direction`) and the necks' strain at a stretch against the material's limit (`kirigami.strain`). A pitch
too small for its slots and necks, a slot end outside the table, or fewer than two squares each way is refused by
name (`kirigami.pitch`, `kirigami.radius`, `kirigami.count`).

PETG's strain limit keeps the stretch small: a neck turns about 2.4° at r / w = 1, so the sheet above stretches
1.5% before its necks reach the limit. A larger round end lets a neck turn further (5.7° at r / w = 6), at the cost
of wide slots. Its use in PETG is a soft, auxetic panel; a stretch of tens of percent wants TPU.

The bench has a 5 by 5 panel as `flexures/kirigami` (`npx cad check flexures/kirigami`).

## Negative- and zero-stiffness cells

A shallow arch clamped at both ends, pushed at its middle, gives less push back the further it goes over part of its
travel: its stiffness there is negative. Two cosine arches side by side, joined at the middle (`bistable`, after Qiu,
Lang and Slocum), make the cell. Put a positive spring beside it, as stiff as that negative stiffness, and the two
cancel: the pair holds about the same force over a range of travel. That is a zero-stiffness, statically balanced
cell, a weight carried anywhere in the range.

```js
import { curvedCellModel, balancedCellModel, flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' });
const arch = { length: 80, rise: 2.5, thickness: 0.84, width: 6 };
const b = balancedCellModel(arch, petg);
b.cell.stiffness;  // 5.12 N/mm at rest
b.cell.negative;   // { from: 1.03, to: 3.99, least: -1.319 N/mm, at: 2.54 } mm pushed
b.spring;          // 1.319 N/mm: the positive spring that cancels it
b.flat;            // { from: 1.58, to: 3.44, span: 1.86, force: 4.39 N }: within 10% of 0 stiffness
b.leaves;          // { length: 37.2, count: 11 }: what a printed spring of leaves takes
```

`curvedCellModel` runs the beam solver (`beams.mjs`, large deflections) on the two drawn arches, the shuttle pushed
along -y with its slide and turn left free, and gives the force curve with its slope at each step, the stiffness at
rest, the push where it gives (`snap`), the range where the slope is negative, whether it stays over (`bistable`) and
where (`second`), and the beams' most strain. It stays over when the rise is over 2.31 thicknesses (Qiu et al.); below
that it springs back, though its stiffness still turns negative past the snap. A rise under about a thickness has no
negative stiffness at all, and says so (`cell.negative`).

`balancedCellModel` adds a straight-line spring (by default as stiff as the arches' least slope) and finds the travel
round that point where the pair's slope stays within 10% of the spring's (`within`), and the force there. It also
sizes a printed spring for it: fixed-guided leaves side by side, each 12 E I / l³ with strain 3 t δ / l² (Howell),
each as long as it must be to stay within half the strain limit at the far end of the range.

That sizing is why the balanced cell is a model here and its spring is not drawn: a spring soft enough (1.3 N/mm) yet
carrying 4.4 N at a low strain must hold its energy in a lot of plastic. The cell above wants eleven leaves of 37 mm,
409 mm of leaf against the arches' 160 mm. Leaves in series (a wave spring) cannot do it at all: each leaf carries the
whole force, so its strain allows only a few millimetres of leaf. An arch balanced this way is a large part.

**The balanced strip cell.** The compact answer is the buckled switch's strip, squeezed into its frame, balanced at its
middle. Held square, as the switch's pad is, the strip goes over in its symmetric shape and is negative only near its
middle. Free to turn, it goes over S-shaped, and its force falls in a straight line, the same negative stiffness most
of the way across (Vangbo): a straight spring cancels all of it. So `balancedStrip(p, material)` makes the pad a ring
round a disc printed in place in it (a pin, so the pad turns freely), the disc on the knob's stem, and the knob presses
into a carriage on two leaves from one post on the frame (a parallel guide, free to draw in at its ends, so its force
stays straight; leaves held at both ends would stretch and stiffen).

```js
import { balancedStrip, balancedStripModel, flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 }); // strain limit 1.25%
const cell = { length: 90, thickness: 0.84, width: 6, squeeze: 0.28, base: 12 };
const c = balancedStripModel(cell, petg);
c.negative; // -0.133 N/mm: the strip alone at its middle, its pad turned 6°
c.spring;   // { stiffness: 0.147, thickness: 0.84, length: 44.03 }: two leaves, 10% over the strip
c.flat;     // { from: -1.30, to: 1.82, span: 3.11, force: 0.012 N }: within 10% of 0 stiffness
c.margin;   // 2.33: strip, stem and leaves at 0.54% against PETG's 1.25%
c.grams;    // 19.0, strip and frame
balancedStrip(cell, petg); // the strip (its disc and stem printed in place in the ring) and the frame, side by side
```

`balancedStripModel` runs the beam solver on the strip, the pin, the stem and the leaves together: squeezed with the
knob at the middle, then pushed the strip's rise either way. The spring is sized to the strip (10% over, so the middle
stays stable; a softer one fails by name, `cell.stable`) and its leaves to stay within half the strain limit over the
rise. Flat over 3.11 mm with two 44 mm leaves, where the arch above wanted 409 mm of leaf for 1.86 mm. The pin's
0.3 mm of play and its rub are left out of the model, and the knob is taken as held without play (a press fit, an
estimate).

## Developable mechanisms: a four-bar in a tube's wall

A developable mechanism is made of pieces of a surface: at rest it is the surface and nothing stands out of it; moved,
its links leave the surface, outward or inward (Nelson and others). On a cylinder whose joints' axes run
along it, the mechanism is a planar one seen end on: a four-bar whose joints are four points on the wall's circle,
its links the arcs of wall between them, the rest of the tube its ground. A grip's housing that grows a bump under the
fingers, or a tube whose side opens, is one.

```js
import { tubeFourBar, tubeFourBarModel, flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 });
const tube = { radius: 20, wall: 2.5, height: 20, joints: [200, 140, 60, -20], hinge: { flex: 8, thickness: 0.84 } };
const m = tubeFourBarModel(tube, petg);
m.travel;    // [-8.8, 8.8]: the input's turn each way at PETG's strain limit, degrees
m.at(-4.4);  // turns, strain 0.63%, torque -89.8 N·mm, how far each link stands out of the tube and in
m.grams;     // 6.69
tubeFourBar(tube); // the tube, standing, one piece
tubeFourBarModel({ ...tube, turn: -4.4 }, petg, { printer: { line: 0.42, layer: 0.2 } }).findings; // webs, layers, strain, gap, surface
```

`joints` gives the four hinges' places round the tube in degrees, in order: the input's hinge on the ground, the input
to the coupler, the coupler to the output, the output's hinge on the ground. The links move as the rigid four-bar's
(the pseudo-rigid-body model, Howell), each hinge a torsion spring at its web's middle:

| Quantity                        | Formula                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A link's length                 | the chord between its two hinges, 2 R sin(arc / 2)                                                            |
| The coupler's far hinge         | where the circles about the input's moved end and the output's ground hinge meet, on the side it lies at rest |
| A hinge's bending length        | l_eff = l - 2 rr + 2 ∫ (t / t(s))³ ds over each round corner, t(s) = t + 2 (rr - √(rr² - s²))                 |
| Each hinge's stiffness          | E I / l_eff, I = H t³ / 12 (a living hinge)                                                                   |
| Each hinge's strain             | t ψ / 2 l_eff at a turn ψ (at the web's thin middle)                                                          |
| The input's torque              | the slope of Σ ½ K ψ² with the input's turn                                                                   |
| How far a link stands out or in | the most and least distance of its wall's middle from the axis, less R                                        |

Each hinge is the wall thinned to a web on its middle by a pocket from the outside and one from the inside, each
pocket's corners at the web rounded (radius rr, the pocket's depth or half the web if less). The rounds thicken the
web's ends, so it bends as a shorter one: on the bench tube the 8 mm web is 6.34 mm thin and bends as 7.20 mm, about 11%
stiffer than the 8 mm figure (`m.hinge.length`). A positive turn takes the input out of the tube, a negative one in. Printed standing, every hinge's axis is up z, so it bends within its layers, and
the first layer is the tube's whole ring. A web is straight on a curved wall, so its length is kept under
√(2 R (wall - t)), where its ends stand a quarter of the pockets' cut off the wall's middle (`developable.hinge`).

`tubeFourBarModel`'s `findings` check the webs in whole printed lines (`developable.web`), the length in whole layers
(`developable.layers`), the hinges' strain at the input's turn (`developable.strain`), the links that are not joined
apart (`developable.gap`), and says how far each link stands out and in (`developable.surface`). Joints out of order,
arcs too short for two hinges, or a wall thicker than the radius are refused by name (`developable.*`).

The bench has this tube as `flexures/tube`.

**On a cone.** With the joints' axes on a cone's rulings, which all meet at its apex, the mechanism is a spherical
four-bar about the apex (Hyatt, Magleby and Howell): each link turns about the apex, and a link's length is the angle
between its two joints' axes. `coneFourBar(p)` draws it standing on its wide end, the wall leaning in by the cone's
half-angle `angle`, each hinge a web down a ruling cut by pockets from both faces with round corners; the inside
overhangs by that angle and nothing else does. `coneFourBarModel(p, material)` closes the loop on the sphere and gives
what the tube's model gives, the gap between links not joined among it (every link turns about the apex, so it is the
least distance between their wall middles, less a wall); its `findings` check that gap as the tube's do
(`developable.gap`, at least `clearance`, 0.3 mm by default) and adds `developable.overhang`. Turned -135° (far past
its hinges' limit), the cone below folds two links that are not joined into each other, and `developable.gap` fails.

```js
import { coneFourBar, coneFourBarModel, flexureMaterial } from '@rulecad/flexures';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG', density: 1.27 }); // strain limit 1.25%
const cone = { radius: 26, angle: 20, wall: 2.5, height: 20, joints: [200, 140, 60, -20], hinge: { flex: 7, thickness: 0.84 } };
const c = coneFourBarModel(cone, petg);
c.links;    // { input: 19.69, coupler: 25.40, output: 25.40, ground: 37.49 } degrees between the axes
c.hinge;    // { stiffness: 306.79 N·mm a radian, length: 6.20, width: 21.28 }: each web as long as the slant
c.at(-3.7); // strain 0.61% (2.05 times under PETG's limit), torque -92.9 N·mm; the input and coupler 1.47 mm in
c.grams;    // 8.29
```

| Quantity            | Formula                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| A joint's axis      | (-sin κ cos q, -sin κ sin q, cos κ), up its ruling to the apex                                                                        |
| A link's length     | acos(u_i · u_j) = acos(sin²κ cos(q_j - q_i) + cos²κ)                                                                                  |
| The output's turn ψ | C0 turned ψ about D keeps B · C = B0 · C0: a cos ψ + b sin ψ + c, a = B · C0 - (B · D)(D · C0), b = B · (D × C0), c = (B · D)(D · C0) |
| A hinge's stiffness | E b t³ / 12 l_eff, b = H / cos κ, the slant                                                                                           |

As the angle goes to 0 the apex goes far off and the cone four-bar is the tube's, joint for joint (the test holds them
to 0.001°).

## What the models are good for

Beam theory and the pseudo-rigid-body model, good while a flexure's travel is a few times its thickness; past that,
the elastica above for a leaf, and the large-deflection beam solver, which the catalogue's models and a lamina's
physics run on the flexures as drawn. The material's strain limit is yours to set: PLA is brittle and creeps when
held bent; PETG and nylon last far longer; living hinges want TPU or polypropylene. Measured limits, with their sources, belong in the material's rule set. A rubber's strength over its
modulus (3.2 for TPU 95A) is no limit at all, so `flexureMaterial` takes the rule set's `flex_strain` for it (25% for
the kit's `tpu`, an estimate: neither maker's sheet gives a fatigue limit) and refuses a rubber without one.

## What the package exports

A stated list of names: each flexure and its model (the model is the flexure's name with `Model` after it), the
composing, curve, beam-solver and lamina functions on this page, and two of the three checks for work of your own
(`said`, `printerOf`). The third, `need`, is a helper rather than a flexure, so it is on a subpath of its own,
`@rulecad/flexures/inputs`, with the other two. The helpers the flexures are built from (a beam's thickness along its
length, a wave spring's or a spiral's centre line, the material and strain-verdict checks every model calls) stay
inside the package, so they can change without breaking a design. The list is stated in `flexures.mjs` and held by a
test; `beamProfile`, `materialOf`, `spiralPath`, `STRAIN_CAP`, `strainVerdict` and `waveSpringPath`, which an earlier
version passed on by accident, are no longer exported.

The same functions are also given by topic, for a shorter list to find one in:

- `@rulecad/flexures/bistables`: the flexures that snap over and stay (`bistable`, `tiltedBistable`, `buckledSwitch`,
  `tiltedTristable`, `balancedStrip`, `youngBistable`, `tensuralBistable`, each with its model, and `snapCurve`).
- `@rulecad/flexures/pivots`: the flexures that turn (the notch, elliptical, fillet, hyperbolic and living hinges,
  `pivotPair`, `cartwheel`, `butterflyPivot`, `rollingJoint`, `splitTube`, the LET joint and its arrays, each with its
  model, and `angleStop`).
- `@rulecad/flexures/lattices`: `latticeCell`, `latticeBlock`, `latticeBlockModel` and `latticeFindings`.
- `@rulecad/flexures/inputs`: `need`, `said` and `printerOf`, the checks for a model of your own.

`import { notchHingeModel } from '@rulecad/flexures/pivots'` gives the very function `@rulecad/flexures` gives, so
either import works and the two can be mixed.

## Sources

- Howell, L. L., _Compliant Mechanisms_, Wiley, 2001: the pseudo-rigid-body model, the fixed-guided beam, the
  parallel guide's drop.
- Smith, S. T., _Flexures: Elements of Elastic Mechanisms_, CRC Press, 2000: notch hinges and their stress.
- Bisshopp, K. E., and Drucker, D. C., "Large deflection of cantilever beams", _Quarterly of Applied Mathematics_ 3(3), 1945: the elastica of a cantilever under a tip load.
- Paros, J. M., and Weisbord, L., "How to design flexure hinges", _Machine Design_, 1965: the notch hinge's stiffness.
- Jacobsen, J. O., Chen, G., Howell, L. L., and Magleby, S. P., "Lamina Emergent Torsional (LET) joint", _Mechanism and Machine Theory_ 44(11), 2009: the LET joint and its stiffness as torsion and bending segments in series and parallel.
- Howell, L. L., Midha, A., and Murphy, M. D., "Dimensional synthesis of compliant constant-force slider mechanisms", _Machine Elements and Machine Dynamics_, ASME DE-71, 1994: the constant-force slider-crank.
- Lobontiu, N., _Compliant Mechanisms: Design of Flexure Hinges_, CRC Press, 2003: elliptical, corner-filleted and hyperbolic notch profiles.
- BASF, _Snap-Fit Design Manual_, and Bayer MaterialScience, _Snap-Fit Joints for Plastics_: the cantilever hook's deflection, insertion and removal forces.
- Wahl, A. M., _Mechanical Springs_, 2nd ed., McGraw-Hill, 1963: flat spiral springs, the moment and stiffness EI / L with the outer end clamped.
- Young, W. C., and Budynas, R. G., _Roark's Formulas for Stress and Strain_, 7th ed., 2002: a rectangular bar's torsion constant and peak shear, and an open thin-walled section's (the split tube).
- Schenk, M., and Guest, S. D., "Geometry of Miura-folded metamaterials", _Proceedings of the National Academy of Sciences_ 110(9), 3276-3281, 2013: the Miura cell and its fold angle.
- Gibson, L. J., and Ashby, M. F., _Cellular Solids: Structure and Properties_, 2nd ed., Cambridge University Press, 1997, chapter 4: a honeycomb's in-plane moduli, Poisson's ratios and buckling from its walls' bending, and the re-entrant cell's negative Poisson's ratio.
- Grima, J. N., and Evans, K. E., "Auxetic behavior from rotating squares", _Journal of Materials Science Letters_ 19(17), 1563-1565, 2000: the rotating-squares mechanism and its Poisson's ratio of -1.
- Nelson, T. G., Zimmerman, T. K., Magleby, S. P., Lang, R. J., and Howell, L. L., "Developable mechanisms on developable surfaces", _Science Robotics_ 4(27), 2019: mechanisms whose links are pieces of a cylinder or cone, at rest the surface.
- Guest, S. D., and Pellegrino, S., "The folding of triangulated cylinders, Part I: Geometric considerations", _Journal of Applied Mechanics_ 61, 773-777, 1994: the triangulated cylinder (the Kresling pattern) and its two stable states.
- Qiu, J., Lang, J. H., and Slocum, A. H., "A curved-beam bistable mechanism", _Journal of Microelectromechanical Systems_ 13(2), 2004: the double curved beam and its bistability condition.
- Jensen, B. D., and Howell, L. L., "Bistable configurations of compliant mechanisms modeled using four links and translational joints", _Journal of Mechanical Design_ 126(4), 2004: bistable compliant mechanisms, among them a shuttle on two leaves.
- Vangbo, M., "An analytical analysis of a compressed bistable buckled beam", _Sensors and Actuators A_ 69(3), 1998: the squeezed strip and its snap, and its S-shaped way over, straight in force, when its middle is free to turn.
- Hanna, B. H., Lund, J. M., Lang, R. J., Magleby, S. P., and Howell, L. L., "Waterbomb base: a symmetric single-vertex bistable origami mechanism", _Smart Materials and Structures_ 23(9), 094009, 2014: the waterbomb base and its symmetric fold.
- Hyatt, L. P., Magleby, S. P., and Howell, L. L., "Developable mechanisms on right conical surfaces", _Mechanism and Machine Theory_ 149, 2020: spherical mechanisms on a cone, their joints' axes on its rulings.
- Bambu Lab, TPU 95A technical data sheet V3.0, and Polymaker, PolyFlex TPU95-HF technical data sheet V5.5: the `tpu` rule set's figures.
- Henein, S., Spanoudakis, P., Droz, S., Myklebust, L. I., and Onillon, E., "Flexure pivot for aerospace mechanisms", _10th European Space Mechanisms and Tribology Symposium_, ESA SP-524, 2003: the butterfly pivot, its four stages and its titanium prototype.
- Cannon, J. R., Lusk, C. P., and Howell, L. L., "Compliant rolling-contact element mechanisms", ASME DETC2005-84073, 2005: the CORE.
- Halverson, P. A., Howell, L. L., and Magleby, S. P., "Tension-based multi-stable compliant rolling-contact elements", _13th National Conference on Mechanisms and Machines_ (NaCoMM 2007): a band's bending stress E h / 2R on a rolling surface, its tension stress E ε.
- Jeanneau, A., Herder, J., Laliberté, T., and Gosselin, C., "A compliant rolling contact joint and its application in a 3-dof planar parallel mechanism with kinematic analysis", ASME DETC2004-57264, 2004.
- ASM Aerospace Specification Metals, Ti-6Al-4V (Grade 5), annealed: E 113.8 GPa, for the check against Henein's pivot.
- Norton, R. L., _Design of Machinery_, McGraw-Hill: Grashof's condition and the transmission angle.
- Oh, Y. S., and Kota, S., "Synthesis of multistable equilibrium compliant mechanisms using combinations of bistable mechanisms", _Journal of Mechanical Design_ 131(2), 2009: bistable mechanisms combined in series and in parallel for more stable states.
- Jensen, B. D., Howell, L. L., and Roach, G. M., "Bistable compliant mechanism", US Patent 6,215,081, 2001: the Young bistable mechanism, its classes and its pseudo-rigid-body model.
- Howell, L. L., and Masters, N., "Self-retracting fully compliant bistable micromechanism", US Patent 7,126,446, 2006: the coupling with tensural pivots (its FIGS. 1 to 3), drawn here as the tensural bistable.
- Wilcox, D. L., and Howell, L. L., "Fully compliant tensural bistable micromechanisms (FTBM)", _Journal of Microelectromechanical Systems_ 14(6), 1223-1235, 2005: the class's name (its text was not read here).
- Smith, R., Ricks, D., and Morrise, J., "Compliant anti-backlash gear", US Patent Application 2023/0003291 A1, 2023: teeth as pairs of compliant members that pinch the mating tooth.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
