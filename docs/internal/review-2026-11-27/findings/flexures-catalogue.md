# Review: @rulecad/flexures, the catalogue (key: flexures-catalogue)

Files finished: all 16 in scope read in full (pivots, bistables, clicks, stages, linkages, amplifiers, gripper,
developable, folding, origami, kirigami, lattices, cells, outofplane, gearteeth, synth). README sections for them read.
Test bodies skimmed: kirigami, buckled switch, the README-check tests; test names listed for the rest.
Commit e71ed25. Scripts: scratch/flexures-catalogue/ (readme1-4.mjs, bs2.mjs, geo.mjs,
piv.mjs, grip.mjs, dev.mjs, hostile.mjs, neck.mjs).

## Assessment

The catalogue is better than its speed of growth suggests. Nearly every generator follows one pattern: a layout
function that checks its inputs by name, a drawing that unions 2D outlines and extrudes once, and a model that runs
both a closed form (pseudo-rigid-body, Euler, Gibson and Ashby, Grima and Evans) and the kit's large-deflection
beam solver on the drawn geometry, returning findings in the kit's shape and a `rests` list of assumptions. I
reproduced about 60 README numbers; all but one block matched to the printed digits. The formulas I checked against
independent references were right. The main problems are not wrong numbers. They are a split API (three error styles,
two findings styles), no checks for wrong units, raw TypeErrors on some entry points, a lot of copied helpers, and one
README table that quietly uses non-default parameters.

## Per-generator table

| Generator | Model behind it | Verdict |
|---|---|---|
| tiltedBistable(+Model) | fixed-guided closed form + beam solver with frame, nudge | solid (closed form 18.13 vs solver 18.14 N/mm, reproduced) |
| buckledSwitch(+Model) | Euler + first-mode rise + solver + frame give | solid; README table uses base 12 (F1) |
| balancedStrip(+Model) | solver on strip+pin+spring, secant-sized spring | solid but heavy; cached |
| tiltedTristable(+Model) | solver, two pairs in series | solid |
| youngBistable(+Model) | solver + PRB four-bar (gamma 0.85, Ktheta 2.65, Howell's fixed-pinned values) | solid; default layout an estimate off a patent drawing (said so) |
| tensuralBistable(+Model) | closure c(1-cos a), EA d/2a + solver | solid (hand 33.56 N reproduced) |
| fourBar, sliderCrank | PRB + solver solve() | solid (PRB 75.57 vs solver 75.46 N.mm) |
| bridge, rhombus, lever | rigid kinematics + 2K/L^2 sin^2 a + solver | solid (stiffness formula re-derived) |
| butterflyPivot | 4EI/L(1+3q+3q^2) + solver drift | solid (model 212.9 vs my solver run 211.2 N.mm/rad; drift 0.013 vs 0.28 mm reproduced) |
| xyThetaStage | guide turning stiffness 2EAc^2/L+2EI/L, series | adequate (formula re-derived; 1% solver claim not reproduced) |
| rollingJoint | strain t/2rho, kinematic range | thin: no band tension/preload or slip model; odd angle() (F10) |
| gripperJaws | guides, bar, tongue, stall-torque sweep | solid, the deepest model here |
| tube/coneFourBar | rigid planar / spherical four-bar + living hinges | solid kinematics; cone has no gap check (F9) |
| letArray, foldSheet, foldCheck | series/parallel LET, manifold clash check | solid |
| miura | Schenk and Guest cell | solid geometry (matched closed form to 1e-15; facets planar) |
| kreslingModel/Tube | Guest and Pellegrino geometry; bar-energy estimate | geometry solid (sides equal in both states, reproduced); energy an estimate (said so) |
| waterbomb | symmetric single-vertex fold, derived here | solid geometry (sector angle kept to 3e-16); symmetric fold only |
| rotatingSquares, neckHingeModel | own FE table + Grima and Evans | solid (E formula re-derived; FE stiffness mesh-converged) |
| latticeCell/Block | Gibson and Ashby + fea frame | solid formulas; no thick-wall warning (F6) |
| curvedCell, balancedCell | solver; spring sized, not drawn | demonstration-grade spring, honest about it |
| splitToothGear | Castigliano + Timoshenko shear + solver | solid (bending 17.28 vs solver 17.29) |
| outOfPlane | linear grillage | thin, internal (not exported), undeclared returns |
| shapeCurve, meander | CMA-ES over solver | research-grade; no input validation (F4) |

## References checked

1. Gibson and Ashby, Cellular Solids 2nd ed., ch. 4: E1, E2, nu12, nu21, G12, density, buckling (n=0.686) checked
   term by term against lattices.mjs:78-83; regular cell gives E1=E2=2.309 E(t/l)^3, nu=1, buckle 0.2235 (run).
   Wall-strain expressions re-derived from M = P l sin(theta)/2: match.
2. Schenk and Guest, PNAS 110(9) 2013, Miura cell H, S, L, V: kit's cell equals the closed form at 30 deg, 60 deg
   sector to 1e-15 (geo.mjs).
3. Guest and Pellegrino 1994 Kresling geometry: both states keep side a=42.8826 and diagonal b=32.9722 (geo.mjs);
   second root phi1 = pi + alpha - phi0 re-derived.
4. Grima and Evans 2000 rotating squares, E = 8K/(s^2 b (1 - sin 2a)): re-derived from neck energy with nu=-1.
5. Paros and Weisbord thin neck: table ratio 1.22 at r/w=1, 1.05 at 6 (run); neckFE stiffness converges
   (0.04115, 0.04091, 0.04088, 0.04088 at h 0.1, 0.05, 0.04, 0.025); peak strain still rising (0.2967 -> 0.2991).
6. Cartwheel/butterfly blade stiffness 4EI/L(1+3q+3q^2) re-derived from beam end moments (q=0 gives 4EI/L; cross
   at middle gives EI/L); checked against the kit's solver at 1% (piv.mjs).
7. Clamped buckled strip: rise (2/pi) sqrt(Ls - pi^2 t^2/3) re-derived from arc length h^2 pi^2/4L and Euler
   shortening pi^2 t^2/3L.
8. Howell PRB fixed-pinned gamma 0.85, Ktheta 2.65: standard values.
9. Bridge amplifier 2K/(L^2 sin^2 a) for 8 pivots: re-derived by energy.
10. Tensural stretch c(1 - cos a) and tension EA d/2a: re-derived.

## Findings

### F1 (medium, docs) The README's buckled-switch table is computed with base 12, not the default 10, and says nothing
- Where: README.md table row "buckledSwitch, strip 50 squeezed 0.4"; bistables.mjs:239 (base default 10); test.mjs:1472.
- Repro: `buckledSwitchModel({ length: 50, thickness: 0.84, width: 6, squeeze: 0.4 }, PLA)` (readme3.mjs) gives give
  0.120 mm (README 0.082), rise 2.03 (2.19), snap 5.70 N (7.00), strain 1.39% (1.62%), 9.6 g (10.6), and a
  `warn switch.frame`. With `base: 12` (bs2.mjs) every README figure comes back. The README-check test passes
  `base: 12`, so it guards the text against the wrong call.
- Fix: say "base 12" in the table, or regenerate it at the defaults; have README tests call with exactly the
  parameters the README shows.

### F2 (medium, robustness) Wrong units are accepted silently, and a percent strain limit passes every strain check
- Where: every model's material check, e.g. linkages.mjs:152-153, bistables.mjs:165, amplifiers.mjs:27-30.
- Repro (hostile.mjs): `fourBarModel(cr, { E: 2680, strainLimit: 2 })` returns `pass flexure.strain`; `{ E: 2.68 }`
  (GPa) returns K 0.16 N.mm/rad, 1000 times low, no warning. The README examples themselves build materials by hand
  (`{ E: 2680, strainLimit: 0.02 }`), inviting this.
- Impact: a maker or agent writing 2 for 2% gets green checks on parts that will break.
- Fix: one shared material check: refuse strainLimit >= 0.5 and E outside about 1 to 300000 MPa with a plain
  message ("strainLimit is a fraction: 0.02 for 2%").

### F3 (medium, api) Three error conventions and two findings conventions across one catalogue
- Where: plain `Error('what: ...')` (pivots, linkages, bistables, clicks, stages, gearteeth); `Error` with `code`
  property only (folding.mjs:20, origami.mjs:22); `Error('code: what: ...')` plus property (developable.mjs:20,
  kirigami.mjs:28, lattices.mjs:23, cells.mjs:14). Findings inside the model (most) versus separate
  `tubeFourBarFindings/latticeFindings/kirigamiFindings(p, printer, material, model)` with different argument order;
  `rests` means assumptions in tiltedTristableModel's result while its internal `rests` are places.
- Repro: hostile.mjs output shows messages "[lattice.input] lattice.input: latticeCell: ..." beside
  "fourBar: give the linkage's parameters" (no code).
- Impact: a program or agent can't branch on `err.code` across the kit; a newcomer must learn two calling shapes.
- Fix: one `refuse(code, what, text)` in a shared module, codes on every refusal; models always return findings,
  printer optional.

### F4 (medium, robustness) Documented entry points crash with raw TypeErrors on missing or null input
- Repro (hostile.mjs): `fourBarModel(p)` with no material -> "Cannot read properties of undefined (reading
  'strainLimit')"; `butterflyPivot(null)` -> "Cannot use 'in' operator"; `rollingJoint(null)`, `miuraModel(null)`,
  `letArray(null)` -> "Cannot read properties of null"; `shapeCurve({})` -> "Cannot destructure property
  'Symbol(Symbol.iterator)'"; shapeCurve without material -> TypeError.
- Where: linkages.mjs:151, stages.mjs:50/257, origami.mjs:34, folding.mjs:34, synth.mjs:109.
- Fix: the guard most generators already have (`if (!p || typeof p !== 'object')`), and a job check in shapeCurve.

### F5 (medium, maintainability) Helpers copied file to file
- `beamOutline` exported from bistables.mjs:27 and copied verbatim in stages.mjs:29; `pad` copied in clicks.mjs:38;
  `rect` in bistables, clicks, linkages, gripper; `ccw` in clicks and stages; `segDist` in pivots and clicks (different
  signatures); a `size()` validator re-written in pivots, developable, kirigami, cells, lattices (`positive`), each with
  its own code scheme; `n2` re-defined in gripper.mjs:24. Lines run to 300+ characters (e.g. bistables.mjs:203-208).
- Impact: a fix to one copy misses the others; reviewing a dense line is slow.
- Fix: one geometry/validation helper module; a line-length limit in the linter.

### F6 (medium, correctness) latticeCell returns Gibson and Ashby figures for thick walls with no warning
- Where: lattices.mjs:72-86, latticeFindings (lattices.mjs:246).
- Repro: `latticeCell({ slant: 2, upright: 2, angle: 30, thickness: 1, depth: 5 }, pla)` (t/l 0.5) returns E2 773.6
  MPa and density 0.58 silently; the JSDoc says the formulas hold only for t/l under about 0.25.
- Impact: a thick-walled lattice gets a confidently wrong modulus (the thin-wall theory underestimates axial
  stiffness), in an edge case.
- Fix: a `lattice.thick` warn finding past t/l 0.25 (and in latticeFindings), pointing to latticeBlockModel.

### F7 (low, usability) NaN is reported as "got null"
- Repro: `fourBar({... crank: NaN })` -> "crank is a size above 0 (got null)"; same in fillet, kirigami, miura,
  waterbomb messages (JSON.stringify(NaN) is "null").
- Fix: a `said()` that prints NaN/Infinity/undefined as themselves (developable.mjs:21 nearly does).

### F8 (low, consistency) Strain levels differ between generators
- tilted/buckled/tristable/four-bar/amplifiers fail only above the limit (bistables.mjs:211, linkages.mjs:179);
  Young, tensural and the gear warn under twice it (clicks.mjs:224, gearteeth.mjs:151). The README tilted bistable
  at 1.65% of a 2% limit passes; a Young at the same margin would warn.
- Fix: one policy (pass at margin >= 2 or the travelStop 0.8, warn under, fail over), used everywhere.

### F9 (low, correctness) The cone four-bar has no clearance check; neither developable checks its hinges' pinch
- coneFourBarModel's at() returns no `gap` (developable.mjs:282) while the tube's does; coneFourBarFindings has no
  developable.gap. Repro: dev.mjs, `c.at(-25)` keys: turns, strain, torque, out, in.
- Fix: port the tube's unjoined-link gap to the sphere.

### F10 (low, api/docs) Odd or undeclared results
- rollingJointModel: `angle(e)` returns either 0 or the whole range (stages.mjs:404); `strain(th)` is Infinity past
  the range; `travel` and `contact` are returned but not in the JSDoc. outOfPlane returns `nodes` and `most`, not
  declared (outofplane.d.mts), and is not exported from the index though lamina uses it.
- Fix: declare or drop; make angle() return the range only when the strain allows.

### F11 (low, docs) Small README drift
- README "What the models are good for": "the other flexures' large-deflection models are on the roadmap", while the
  catalogue runs the large-deflection solver everywhere. Waterbomb grams README 3.97, code 4.00 (geo.mjs).

### F12 (low, data) The neck table's peak strain is about 1% under the mesh-converged value
- neck.mjs: rho 1 strain 0.2747/0.2881/0.2967/0.2991 at h 0.1/0.05/0.04/0.025; stiffness converged. Unconservative
  by ~1%: worth a note in the table's comment, or regenerate at h 0.025.

### F13 (low, tests) Some hand sums restate the code's own formula; shapeCurve has one happy-path test
- e.g. test.mjs kirigami test computes E by the same expression the code uses (I re-derived it independently: it is
  right). shapeCurve (synth.mjs) is tested once with 300 evaluations and no refusal cases.

## Strengths
- Two methods for most models: closed form beside the beam solver on the drawn geometry, and both reported
  (four-bar torque 75.57 vs 75.46; tilted stiffness 18.13 vs 18.14; gear 17.28 vs 17.29; butterfly 212.9 vs 211.2).
- README figures are tested against the code (test.mjs:1461, 1915, 2324, 2440); ~60 numbers reproduced.
- Inputs refused by name with what would work, before any sums, in most generators (hostile.mjs).
- Every model returns `rests`, naming its estimates (patent proportions, friction 0.4, bar-energy Kresling).
- Printability designed in: one 2D union then extrude, rounds at inside corners, sloped panels, whole-line findings.
- Geometry exact where checkable: Miura, Kresling, waterbomb invariants hold to 1e-13 or better.
- CI test workflow green on main (run 46006256847).

## Coverage
Read fully: the 16 source files in scope. Skimmed: README sections, test.mjs for the catalogue, .d.mts for stages and
outofplane. Not covered: core.mjs's notch/elliptical hinges, cartwheel and LET joint (core reviewer's scope); foldCheck,
balancedStrip, tristable, slider-crank and xyTheta not executed; elements.mjs (gauge, clutch) not read; no browser run.

REPORT COMPLETE
