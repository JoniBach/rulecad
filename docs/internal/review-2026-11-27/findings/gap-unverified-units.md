# gap-unverified-units: checker pass on frames-motion and flexures-catalogue, plus never-run catalogue models

Progress: started. Files finished: (none yet)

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
