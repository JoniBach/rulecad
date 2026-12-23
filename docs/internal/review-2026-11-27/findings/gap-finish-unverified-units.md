# gap-finish-unverified-units: finishing the checker pass on frames-motion and flexures-catalogue

Progress: COMPLETE. Files finished: elements.mjs (full), xyThetaStageModel, foldCheck strain branch; all never-run models executed; G-C recomputed; verdicts on frames-motion F1-F5 and flexures-catalogue F1-F6 written.

## Findings

(Findings are added as they are established; final ordering and severities in the summary at the end.)

### G-A (medium, api/units, reproduced) sliderCrankModel takes its torque in N m while slipClutchModel, its own torque() result and the rest of the catalogue use N·mm; a torque given in N·mm is accepted 1000x high and every check passes
- Where: packages/flexures/linkages.mjs:296 (JSDoc "torque: at the crank, N m"), :322 (`T * 1000`), :34 (fourBar's message "torque ... in N m"); compare elements.mjs:265 (slipClutchModel `torque` in N·mm) and linkages.mjs:302 (the model's own `torque(deg)` returns N·mm).
- Repro (scratch/gap-unverified-units/hostile.mjs): `sliderCrankModel({ crank: 15, coupler: 35, angle: 100, width: 6, flex: { length: 6, thickness: 0.84, fillet: 0 }, guide: { length: 25, thickness: 0.84 } }, PLA, { torque: 200 })` (200 N·mm meant) returns force(0, 200) = 14,750 N at the slider and every finding pass (linkage.stroke, flexure.strain, linkage.torque, linkage.force, linkage.clear, linkage.mass).
- Second half: no finding checks the joints or the guide under the push. 14.75 kN through 0.84 x 6 mm flexures (Euler for a 6 mm clamped strip, 4 pi^2 E I / L^2 = 871 N) passes. At the README's 0.2 N m (14.75 N) the joints are fine, so this only bites with a wrong unit or a big motor.
- Fix: one torque unit (N·mm) across the catalogue, or refuse torques over a plausible bound; add a joint-buckling / coupler-load finding (Euler on the flex joints) to linkage.force.

### G-B (medium, robustness, reproduced; upgrades flexures-catalogue F2) A percent strain limit passes every strain check in the force gauge, slip clutch, tristable and three-axis stage too
- Repro (hostile.mjs): `forceGaugeModel({ length: 40, thickness: 0.8, width: 6, range: 5, step: 1 }, { E: 2680, strainLimit: 2 })` gives strain 3.5% and no strain warning (only info gauge.straight); the same call with strainLimit 0.02 gives `fail flexure.strain`. `xyThetaStageModel(<test.mjs stage>, { ...PLA, strainLimit: 2 })` reports "at 200% it travels 476.19 mm along x and y and turns 524.7 degrees either way" as info, with no refusal. tiltedTristableModel with strainLimit 2 passes.
- Where: elements.mjs:149 and :276 (`m.strainLimit > 0` only), stages.mjs:248, the catalogue-wide pattern the first unit named.
- Verdict on catalogue F2: confirmed and widened to every model I ran; keep at medium (an input slip, but the green result is the dangerous kind).

### G-C (high, correctness: missing engineering check, reproduced by hand and with @rulecad/fea; upgrades frames-motion F4 from medium) Rod guides and lead screws of any length pass with no sag, whip or buckling check, and the numbers are large at ordinary spans
- Where: packages/frames/rods.mjs:463-474 (rodMargin: each LM8UU's radial load against its 400 N static rating, nothing else); packages/cad/lib/guides.mjs:120-175 (a rods guide's `length` and the screw's `slen` are taken as given; no span limit). `grep -niE "whip|critical.?speed|buckl"` over packages/frames/*.mjs, packages/motors/*.mjs and packages/cad/lib/*.mjs finds buckling only in framecheck/framesize (aluminium beams), none for rods or screws. rod-8.json's length is "as cut", no limit.
- Repro: scratch/gap-unverified-units/rodsag.mjs. 8 mm steel rod, I = pi d^4/64 = 201.06 mm^4, E 210 GPa, 25 N on each rod (ROD_DEFAULTS.load 50 N over two), centre load (Roark table 8.1, cases 1e and 1c):

| span | pinned ends PL^3/48EI | clamped PL^3/192EI | @rulecad/fea frame, clamped |
|---|---|---|---|
| 300 mm | 0.333 mm | 0.083 mm | 0.084 mm |
| 370 mm | 0.625 | 0.156 | 0.157 |
| 500 mm | 1.542 | 0.385 | 0.386 |
| 800 mm | 6.316 | 1.579 | 1.580 |

  Press-fit printed holders sit between the two cases. `rodMargin(rodCarriageModel('2020-misumi-hfs5', {}), { force: [0,0,-50], moment: [0,0,0] })` returns margin 15.9, level pass, whatever the span.
- Lead screw (T8, root 5.5 mm from t8-screw.json): Thomson critical speed n = 4.76e6 d f / L^2 (inch, rpm, f = 1 simply supported) gives 665 rpm at 1000 mm (89 mm/s at lead 8, 22 mm/s at lead 2) and 2,660 rpm at 500 mm. Euler pinned-pinned on the root: 372 N at 500 mm, 93 N at 1000 mm. A NEMA 17 at 0.4 N m through the screw pushes 2 pi T eta / lead = 207 N (lead 8, eta 0.66), 452 N (lead 2, eta 0.36): a stall against a stop on a 500 mm lead-2 screw, or any push on a 1000 mm screw, exceeds Euler.
- Verdict: frames-motion F4 confirmed. Upgraded to high because the cad command presents a machine as checked (frames README:55 lists sag and buckling among cad's checks, for beams), a maker will read the rods guide the same way, and the sag at a 500 mm span is ten times a typical 0.1 mm budget.
- Fix: rods.span (both rods as beams between their holders, the stated end fixity, against a sag limit), screw.whip (critical speed against the motor's top speed) and screw.buckling (Euler on the root diameter, with the support layout as end fixity) in cad's guide check, each with its formula and source.

### G-D (medium, robustness, reproduced; confirms frames-motion F3) rodMargin returns level 'pass' for a NaN load, including the commonest way one arises
- Repro (scratch/gap-unverified-units/rods.mjs): `rodMargin(rc, { force: [0, 0, undefined * 9.81], moment: [0,0,0] })` (a missing mass times g) gives `{ bearings: [{ radial: null, ratio: null } x2], margin: null, level: 'pass' }`; `[0, NaN, 0]` the same. `-Infinity` fails, and -5000 N fails (margin 0.16), so only NaN slips through.
- Where: packages/frames/rods.mjs:463-474, no input check; compare carriageMargin (guide.mjs:142-143), which refuses.
- Verdict: confirmed, medium (needs an upstream NaN, but the result is a passing check).

### G-E (medium, correctness, reproduced; strengthens frames-motion F1 and F2) beltLayout accepts a tension at 90% of the belt's breaking strength with every finding passing, and works before it refuses
- Repro (scratch/gap-unverified-units/belt.mjs, MGN12H carriage, rail from 30 length 300): tension 500 N on a 700 mm beam returns a layout with no warn or fail anywhere (GT2 6 mm: rated 173 N, breaking 556 N). frames-motion's F2 saw 500 N refused on a 400 mm beam, but only because the stretch pushed the idler onto the rail; on a longer beam nothing stops it.
- Cost before the refusal (400 mm beam, --max-old-space-size=700): 1e4 N 4.8 s and 394 MB RSS, 3e4 N 9.2 s and 562 MB, then a refusal about the idler block; frames-motion's 1e6 N run died out of memory at about 2 GB after 110 s. Memory grows with T because the clamp's toothed wave is drawn before any limit is checked (belts.mjs:191-192, 224-225).
- Verdict: F1 confirmed (medium); F2 confirmed with stronger evidence (medium: cad's guide check catches it, frames alone does not).
- Fix: in tensionOf, refuse above breaking strength and warn above rated_tension, before any geometry.

## Findings added by this pass (gap-finish-unverified-units)

### G-F (high, correctness, reproduced twice: linear and nonlinear beam solver) slipClutchModel reports one slip torque, but a curved arm slips at about 0.69x that one way and 1.8x the other; clutch.torque passes loads it will not carry
- Where: packages/flexures/elements.mjs:285-296. The arm's lift P is solved with the tip free tangentially and no tangential load (`held: [[d, -probe]]`, then `held: [[d, -y*i/8]]`), and the slip torque is n rm P (mu + tan a)/(1 - mu tan a) for both turning directions. On a curved cantilever the tangential push the bump carries (wedge x P) couples into radial deflection: C_rt = r^3/EI ((1 - cos phi) - sin^2 phi / 2) = 0.33 mm/N against C_rr 0.64 mm/N for the README clutch (kit's solver 0.3321 / 0.6412, hand 0.3325 / 0.6410).
- Repro: scratch/gap-finish-unverified-units/clutchnl.mjs (README clutch: radius 15, thickness 1.2, width 6, depth 1, PLA, mu 0.3, 30 deg flank). The kit's own nonlinear beam solver, tip held radially at -1 mm with a tangential load +/- wedge x P iterated to self-consistency:
  - one direction: lift 2.707 N, slip torque 133.6 N.mm, strain 0.50%
  - other direction: lift 1.027 N, slip torque 50.7 N.mm, strain 0.65%
  - model: 73.5 N.mm both ways (README.md:401, :408), strain 0.55%; `{ torque: 30 }` gives pass clutch.torque ("2.45x"). The weak direction is 1.69x, which by the model's own rule (warn under 2x) should warn; at torque 55 the model warns (1.34x) where the weak direction fails (0.92x).
  - Linear version (the stalled reviewer's scratch/gap-unverified-units/clutchdir.mjs) agrees: 49.7 and 170.9 N.mm.
- Impact: a maker sizing a torque limiter or a detent from `c.torque` gets a clutch that slips at two-thirds of the stated torque in one turning direction and holds nearly twice it the other; the strain is also 18% above what is reported in the weak direction. The rests list friction as the estimate, not this.
- Fix: solve the lift with the tangential wedge load applied (the loop above, 8 steps, converges in a few iterations), both signs, and report `torque: { forward, back }` with the check on the smaller; or warn that the figure is for an arm with no tangential load. Add a README line that a curved-arm clutch is directional.

### G-C second calculation and revised verdict (this pass): rods confirmed high; lead-screw whip refuted at 300-500 mm; buckling real only for lead-2 screws near stall
- Script: scratch/gap-finish-unverified-units/screw.mjs. Independent of the stalled reviewer's Thomson inch formula: the SI beam formula n = (lambda^2 / 2 pi L^2) sqrt(EI / rho A) (lambda = pi pinned-pinned, 3.927 fixed-pinned), and @rulecad/fea's own `buckling()` and `modes()` on a 24-element T8 root (d 5.5 mm, E 210 GPa, 7.85 g/cm3). Hand and fea agree to 0.1% at every length (a strength of fea):

| screw L | whip, pinned-pinned | whip, fixed-pinned | Euler, pinned | Euler, fixed-pinned |
|---|---|---|---|---|
| 300 mm | 7,447 rpm (993 mm/s at lead 8) | 11,634 rpm | 1,034 N | 2,117 N |
| 400 mm | 4,189 rpm (559 mm/s) | 6,544 rpm | 582 N | 1,191 N |
| 500 mm | 2,681 rpm (357 mm/s; 89 mm/s at lead 2) | 4,188 rpm | 372 N | 762 N |
| 700 mm | 1,368 rpm | 2,137 rpm | 190 N | 389 N |
| 1000 mm | 670 rpm (89 mm/s) | 1,047 rpm | 93 N | 191 N |

- Axial load: cad's motor check (packages/cad/lib/motors.mjs:67, :204, :219) turns the motor's available torque into a thrust "gives N there" with eta = tan(l)/tan(l + atan mu), l at the outside diameter, mu from the guide or 0.2. Recomputed: NEMA 17 at 0.4 N m: 181 N (lead 8, mu 0.2) to 430 N (lead 2, mu 0.15); at the nema17 set's 0.59 N m holding torque: 266-300 N (lead 8), 519-635 N (lead 2). That thrust is reached only when the motor stalls against something (an end stop crash, a jam), not in normal travel, where the load is the user's `loads`.
- Verdict:
  - Rods: G-C confirmed, high. The 8 mm rods' sag (0.33-1.54 mm pinned, 0.08-0.39 clamped, 300-500 mm, 25 N a rod) is never computed; rodsLayout does not even take a length (`rodsLayout(..., { length })` throws "no option length"), so only cad knows the span and cad checks nothing on it.
  - Screw whip: refuted at 300-500 mm. A NEMA 17 on a lead screw is torque-limited well below 2,700 rpm (and a Z axis runs at tens of rpm); whip matters from about 800-1000 mm (670 rpm at 1 m), so it is a long-axis gap (medium), not a common-case one.
  - Screw buckling: partly confirmed, medium. Under the stall thrust the cad check itself computes, a lead-2 screw buckles pinned-pinned from about 400 mm (582 N vs 635 N) and a lead-8 screw at 500 mm is at 72-81% of Euler; in normal running the axial load is the user's load, far below. A guard is cheap: compare the "gives" thrust to Euler on the root with the support layout's end fixity.
  - So the unit's G-C high stands for rods; the screw half is medium. Fix as stated in G-C.

### G-G (medium, correctness: a check silently absent, reproduced) foldCheck drops its fold.strain check when the material has no strainLimit, so a hinge at 7.5x the limit reports only passes
- Where: packages/flexures/folding.mjs:332-333 (`if (lim != null) findings.push(... 'fold.strain' ...)`). Every other model in the catalogue refuses such a material ("the material needs a strainLimit", elements.mjs:149, :276); the README (folding section, "foldCheck ... checks each pose ... fold.strain: each hinge's strain against the material's limit") lists the strain check unconditionally.
- Repro (scratch/gap-unverified-units/fold2.mjs, run here): two 20 x 12 mm panels on one LET joint (width 12, bar 1, slot 1, bridge 1.5, sheet 1.2), folded 90 deg:
  - `{ E: 1810, nu: 0.38 }`: strain 9.37%, findings `pass:fold.clearance` only.
  - `flexureMaterial(PETG)` (limit 1.25%): strain 9.56%, `fail:fold.strain pass:fold.clearance`.
  - strainLimit 1.25 (percent): `pass:fold.strain` (G-B again).
  - fold 1.57 (radians given as degrees): strain 0.17%, all pass, no hint (low).
- Impact: an agent or developer passing a bare `{ E, nu }` (the shape the README's other examples spread into) gets a green fold check on a hinge that will crack on the first fold.
- Fix: refuse a material without strainLimit as the rest of the catalogue does, or emit `warn fold.strain` "no strain limit given: strain not checked".
- Also (low, reproduced): with no `width` on the joint the refusal reads "a joint undefined mm wide has no torsion bar left", where size() elsewhere says "width is a size above 0".

### G-H (low, robustness/performance, reproduced) Smaller faults in elements.mjs
- forceGaugeModel with no material: raw "TypeError: Cannot read properties of undefined (reading 'strainLimit')" (elements.mjs:148 `need(what, {}, m)` lets undefined through; :149 reads it). Same class as flexures-catalogue F4.
- NaN sizes are reported as "got null" (`forceGaugeModel({ length: NaN })` -> "length is a size above 0 (got null)"): catalogue F7, holds here too.
- The gauge's weight re-runs the whole solver: forceGaugeModel takes 2.7 s without a density and 5.4 s with one, because :165 calls forceGauge(p, m), which calls gaugeSums again (elements.mjs:123). Pass the sums in. slipClutchModel redraws too (:301), but has no solver in the drawing.
- slipClutchModel accepts friction 0.9 (outside the 0.2-0.6 its own rests give for printed plastic) on a 45 deg flank: wedge factor 19, slip torque 1,316 N.mm, all pass. A warning past 0.6, or near mu tan a = 1 where the torque is very sensitive, would help.
- A clutch torque given in N m (`{ torque: 0.03 }` meant as 30 N.mm) passes clutch.torque at 2,450x: the mirror image of G-A's unit clash.
- xyThetaStageModel returns no strain verdict at all (only `info stage.travel`), so it cannot fail; its 1% agreement with the beam solver does hold (test 'a three-axis stage ...' run alone: pass 1, 5.6 s), which refutes flexures-catalogue's "1% solver claim not reproduced".

### Spot-checks of the carried-forward findings (G-A..G-E)
- G-A: reproduced. sliderCrankModel README call gives force(0, 0.2) = 14.75 N, all pass (run1.mjs slider); 200 meant as N.mm gives 1000x (the stalled run).
- G-D: reproduced. rodMargin with force [0, NaN, 0] or [0, 0, undefined*9.81] returns margin null, level 'pass'; -Infinity and -5000 N fail.
- G-E: reproduced. beltLayout tension 500 N on a 700 mm beam: no non-pass finding; on a 400 mm beam refused by the idler block, not by the belt.

## Verdicts on the earlier units' top findings (neither had a verify file)

frames-motion:
- F1 (unbounded tension exhausts memory): confirmed (stalled pass measured 1e4 N 4.8 s / 394 MB, 3e4 N 9.2 s / 562 MB; growth is in the clamp's toothed wave, belts.mjs:191-192, 224-225). Medium stands.
- F2 (belt limits only in cad): confirmed with stronger evidence (G-E). Medium.
- F3 (rodMargin passes NaN): confirmed (spot-check above). Medium.
- F4 (no rod sag, screw whip, buckling): confirmed for rods and upgraded to high (G-C); screw half medium after the second calculation.
- F5 (no life from dynamic ratings): confirmed by read. guide.mjs:95 and rods.mjs:126 carry C; `grep -n "life"` over frames/*.mjs and cad/lib/guides.mjs finds nothing; carriageMargin and rodMargin read only C0 and moment ratings. Medium stands.

flexures-catalogue:
- F1 (buckled-switch README table at base 12): confirmed exactly. Default: give 0.120, rise 2.031, snap 5.701 N, strain 1.4%, 9.63 g, `warn switch.frame`; base 12: 0.082, 2.191, 7.00 N, 1.6%, 10.64 g, clean (catv2.mjs). Medium.
- F2 (units unchecked; percent strain passes): confirmed and widened (G-B, G-G; fourBarModel with E 2.68 returns every finding pass). Medium; arguably high where it greenlights a part that breaks, kept at medium as it needs an input slip.
- F3 (three error styles): confirmed by read; elements.mjs uses plain Error with no code (a fourth file in that style), folding.mjs `refuse(code, ...)`. Medium.
- F4 (raw TypeErrors): confirmed (fourBarModel with no material: "Cannot read properties of undefined (reading 'strainLimit')"; forceGaugeModel the same). Medium.
- F5 (copied helpers): confirmed; elements.mjs re-declares `rect` (line 25) a fifth time. Medium (maintainability).
- F6 (lattice thick walls silent): confirmed. latticeCell at t/l 0.5 returns E2 773.6 MPa, density 0.577, no finding. Medium.
- Catalogue table line "xyThetaStage ... 1% solver claim not reproduced": refuted (G-H last bullet).

## Assessment

The five never-run catalogue models and the two gauge/clutch elements work as documented: with README inputs every figure came back to the printed digits (tristable places 0 / 7.93 / 13.31 mm, pushes 2.83 and 5.08 N, 42.6 g; force gauge 0.276 N/mm, 5.39 mm, 0.93%, 7.5 g; slip clutch 1.559 N/mm, 73.5 N.mm, 7.9 g; balanced strip -0.133 N/mm, flat 3.11 mm, margin 2.33, 19.0 g; slider-crank and xyTheta as their tests), and hand sums (24EI/L^3 = 0.2573, Castigliano arc 1.560, wedge 1.0606) agree with the code. Run times are reasonable (0.2 s to 9.5 s, under 260 MB). @rulecad/fea's buckling and modes matched closed-form Euler and critical speed to 0.1%.

What holds the area back is the same pattern the earlier units found, now confirmed: the numbers that are computed are right, but some that matter are not computed (rod sag, screw buckling near stall, guide life), and checks can be talked out of failing by an input slip (percent strain limits, N m vs N.mm torques, a material with no strainLimit in foldCheck, NaN loads in rodMargin). One new modelling fault matters more: the slip clutch reports one slip torque for a part whose curved arms make it directional, so in one turning direction it slips at about 69% of the stated torque and its torque check passes loads it should warn or fail on. All eleven earlier findings checked (frames-motion F1-F5, flexures-catalogue F1-F6) are confirmed; one earlier remark (xyTheta's 1% claim) is refuted; and G-C is split: high for rods, medium for screws, with whip at 300-500 mm refuted.

## Strengths
- README numbers are honest: every figure for tristable, gauge, clutch, balanced strip reproduced exactly from the README calls.
- Two methods side by side: the gauge and clutch report the beam solver next to the closed form (0.276 vs 0.257 N/mm with the rounds explained; arc 1.559 vs 1.560).
- @rulecad/fea's frame buckling and modes agree with hand Euler and critical-speed formulas to 0.1% across five lengths and two end fixities (screw.mjs).
- elements.mjs refuses bad geometry by name with the remedy ("3 arms of 75 deg each ... leave 7.76 mm from a tip to the next root: 11.12 or more (fewer arms, or a shorter sweep)"), and refuses a locking flank (mu tan a >= 1).
- The xyTheta test checks the model against an independent beam-solver build at 1% and passes (5.6 s).
- rests lists are candid about estimates (friction, rigid ring, PLA creep, calibrate with one weight).

## References used
1. Curved cantilever, radial and cross compliance by Castigliano (M = P r sin theta; Roark table 9.2 thin curved beams): C_rr = r^3/EI (phi/2 - sin 2phi/4), C_rt = r^3/EI ((1 - cos phi) - sin^2 phi / 2).
2. Wedge/snap-fit push F = P (mu + tan a)/(1 - mu tan a) (BASF snap-fit design guide), as the kit.
3. Euler column P = pi^2 EI/(K L)^2, K = 1 pinned-pinned, 0.699 fixed-pinned (Roark / Timoshenko and Gere).
4. Critical (whip) speed n = (lambda^2 / 2 pi L^2) sqrt(EI / rho A), lambda = pi, 3.927 (Blevins, Formulas for Natural Frequency, beam table); and Thomson's n = 4.76e6 d f / L^2 (inch) for cross-check: 670 vs 665 rpm at 1 m.
5. Beam sag PL^3/48EI and PL^3/192EI (Roark table 8.1 cases 1e and 1c).
6. Lead-screw efficiency tan(l)/tan(l + atan mu) (Shigley, power screws; flank-angle form in t8-screw.json).
7. Parallel-guide stiffness 24EI/L^3 and drop 3 delta^2 / 5L (Smith, Foundations of Ultraprecision Mechanism Design).

## Coverage
- Read fully: packages/flexures/elements.mjs (304 lines); xyThetaStageModel (stages.mjs:200-247); the xyTheta test (test.mjs:2517-2549); foldCheck's strain branch (folding.mjs:295-335); the three earlier reports (gap-unverified-units.md, frames-motion.md, flexures-catalogue.md).
- Skimmed: cad/lib/motors.mjs:46-232 (slide drive, thrust); cad/lib/guides.mjs:74-175 (screw guide, slen); fea/frame.mjs typedefs and buckling/modes API; rods.mjs/guide.mjs for C and life; README sections for the elements, tristable, balanced strip, xyTheta, foldCheck; t8-screw.json, nema17.json.
- Not covered: tiltedTristable and balancedStrip source (only run, with README and hostile strain inputs from the stalled pass); sliderCrank's guide geometry; no cad workspace with a screw guide was built end to end (the template AGENTS.md is the only one that mentions it); the gauge's pull-side overload stop (read only, not tested); belts.mjs beyond the spot-check.
- Experiments: 13 runs (run1.mjs x7 models, clutchdir.mjs, clutchnl.mjs, elhostile.mjs, screw.mjs x3, rods.mjs, belt.mjs x2, catv.mjs, catv2.mjs, fold2.mjs, one single test). Scripts in scratch/gap-finish-unverified-units/ and .../scratch/gap-unverified-units/.

REPORT COMPLETE
