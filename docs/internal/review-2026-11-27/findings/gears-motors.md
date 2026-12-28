# Review: gears and motors (@rulecad/gears 0.3.4, @rulecad/motors 0.1.7, motor and driver rule sets)

Progress: finished. All files in scope read (see Coverage).

## Assessment
The gear geometry is the best part of this unit and is textbook-correct: base, pitch, tip and root circles, tooth thickness with shift, the undercut limit, the working pressure angle and the shifted centre distance all match ISO 21771/KHK to the last digit (KHK's worked example reproduces exactly), and the drawn flank is a true involute to 2e-5 mm. Planetary sets assemble and are laid out in phase. Lewis, worm efficiency and the Wolfrom efficiency are right. Messages are plain and name the fix; every estimate is marked.
What holds it back is the mesh check: mesh() never recomputes the contact ratio at the centre distance it was given, and never shortens the tips of positively shifted pairs, so it passes pairs that skip or jam; contact(), meant as the measured backstop, returns pass with Infinity backlash for gears that do not touch and misses ring interference outside a 3.5-module window. Motors are well structured and sourced, but the brushless and servo curves are flat to no-load speed, driver currents mix RMS and peak, and user-changed figures are not validated. Tests are strong on geometry and miss each of these failures.

Scores: correctness 3, api_design 4, robustness 3, tests 3, docs 4, maintainability 4.

Scratch scripts: scratch/gears-motors/*.mjs

## Findings (most severe first, updated as found)

### F1 (high, reproduced) mesh() passes positively shifted pairs whose tips reach the mate's root: no tip shortening
- Where: packages/gears/core.mjs:105 (tip = r + m(ha + x)), core.mjs:447-452 (external mesh), core.mjs:487 (tipRoom uses unshifted addendum/dedendum and only when `centre` is given).
- Reference: ISO 21771 / KHK Gear Technical Reference, profile-shifted pairs: the working centre distance a_w grows by y·m, with y < x1 + x2, so the tips must be shortened by (x1 + x2 − y)·m to keep the 0.25 m clearance (KHK: h_a1 = (1 + y − x2) m).
- Repro: scratch/gears-motors/hand.mjs and clear.mjs, clear2.mjs.
  - KHK's worked example (m 3, z 12/24, x 0.6/0.36): the kit gets α_w 26.0886° and a 56.4999 mm exactly (correct), but tips 45.600 / 80.160 mm against KHK's 44.840 / 79.400, so the clearance is 0.370 mm (0.12 m) rather than 0.75 mm.
  - 18/18 at x 1.0/1.0: clearance −0.165 mm; `mesh()` returns only `pass:mesh.contact` and, given its own centre, `pass:mesh.centre`; `contact()` on the same pair: "the teeth cross where the ratio puts them at 24 of 24 steps: they interfere, and jam".
  - 20/20 at 0.8/0.8: clearance −0.025, mesh pass, contact fail. 18/18 at 0.7/0.7: 0.014 mm, both pass. Two 10-tooth pinions at the 0.42 shift the kit's own undercut message asks for: 0.10 mm.
- Impact: a designer who uses `mesh()` (the documented quick check, and what planetary/compound use) gets a pass on a pair that jams or has less tip room than the 0.3 mm print gap.
- Fix: compute y and apply tip shortening (or at least a `mesh.tipClearance` finding from a_w − r_a1 − r_f2) in `mesh()`; expose `tipShortening` on the result.

### F2 (high, reproduced) mesh() reports the contact ratio at the nominal centre, not at the centre it was given; contact() then passes gears that do not touch
- Where: packages/gears/core.mjs:447-452 (contact uses `need` and `aw` from the nominal centre), 479-492 (the given `centre` only adjusts backlash); packages/gears/contact.mjs:64-75 (Infinity backlash and NaN error fall through to `pass`).
- Reference: for an operating centre a', cos α' = a cos α / a', ε = (√(ra1²−rb1²) + √(ra2²−rb2²) − a' sin α') / pb (Dudley 1984 ch. 2; KHK). Computed by hand in scratch/gears-motors/offc.mjs.
- Repro (20/40 teeth, module 1, nominal 30 mm): `mesh(a, b, { centre })`
  - 30.5 mm: mesh says contact 1.635 pass; true 1.167 (should warn).
  - 31.0 mm: mesh says 1.635 pass, centre only "warn: loose enough to knock"; true 0.743: the drive jumps (should fail `mesh.contact`).
  - 32.5 mm: true −0.37 (tips no longer reach the line of action); mesh: pass contact, warn centre; `contact()` returns `pass: as drawn, Infinity mm of play` and `transmission error NaN µm`.
  - centre 1000 mm: still `pass` contact and a `warn`.
- Impact: the README's own workflow ("the axes you plan, checked") passes a layout where the gears skip or never mesh; `cad check` uses contact() for every mesh, and an Infinity/NaN result is reported as a pass.
- Fix: when `centre` is given, recompute α' and ε at it (and fail when ε < 1 or a' ≥ ra1 + ra2 − clearance); in contact(), treat a non-finite meet as "loses contact" (fail).

### F3 (medium, reproduced) contact() only looks within 3.5 modules of the pitch point, so it passes a pinion in a ring that overlaps it further round
- Where: packages/gears/contact.mjs:42 (`reach = 3.5 * mod`), 25 (`near()`), 58.
- Repro: scratch/gears-motors/ring2.mjs places the full drawn outlines (pinion 20 teeth in rings of 26, 24, 23, module 1, at mesh()'s centre and phase()) at 0.5° steps over a pitch and counts pinion outline points outside the ring's tooth space: 96, 678 and 1618 points, the farthest 13 to 18 mm from the pitch point (tip, or trochoid, interference). `contact()` on the same pairs: `pass: as drawn, 0.137 to 0.149 mm of play` for all three. (Ring of 28: 0 overlapping points, contact pass; mesh() fails it by its 10-tooth rule, so mesh is over-strict there and contact under-strict below it.)
- Impact: a library user who trusts the README's "contact ... finds interference where it is" gets a pass on a ring set that jams. In cad, a ring joint also gets mesh()'s rule-of-thumb fail, so the cad path is covered; the bare library is not.
- Fix: for internal pairs test the whole overlap (every tooth within the ring's tip circle), or widen `reach` to the full arc where the tip circles overlap; replace the fixed 10/12-tooth rule with the computed tip-interference condition (KHK: θ1 + inv αw − inv αa1 = (z2/z1)(θ2 + inv αw − inv αa2)), which also honours shift.

### F4 (medium, reproduced) setting() takes "current" as peak for the A4988/DRV8825 and as RMS for the TMC2209, and lets the TMC2209 past its 2.5 V Vref ceiling
- Where: packages/motors/drivers.mjs:32-40; rules a4988.json/drv8825.json (`vref_formula` "Imax = ..."), tmc2209.json (`Irms = ...`, `vref_gain` 0.71, `current_peak` 2.8 unused).
- Reference: Pololu A4988/DRV8825 carrier pages (the trimmer sets the peak, full-step current is 0.707 of it); BigTreeTech/FYSETC TMC2209 pages (Vref sets RMS; Vref input saturates at 2.5 V).
- Repro: scratch/gears-motors/mothostile.mjs: `setting(driver('a4988'), 2)` gives Vref 1.088 V (2 A peak); `setting(driver('tmc2209'), 2)` gives Vref 2.817 V (2 A RMS = 2.83 A peak, past the module's `current_peak` 2.8 A and past the 2.5 V the pin can take) with only a heat-sink warn.
- Impact: the same `setting(d, 2)` call means 41% more coil current on a TMC2209; the impossible Vref passes.
- Fix: name the argument (`{ peak }` or `{ rms }`), convert per driver from `vref_formula`'s kind, and fail Vref above the driver's maximum and peak above `current_peak`.

### F5 (medium, reproduced) Brushless (and servo) torque is flat to no-load speed, so a load check at speed is optimistic
- Where: packages/motors/motors.mjs:374-382.
- Reference: the brushless motor's line T = Kt (V − n/Kv) / R, capped at Kt I_rated (any motor text; the same straight line the DC branch already uses).
- Repro: `performance(motorModel('bldc2204'), { speed })` returns 0.0220 N m at 0, 1500, 3000 and 3100 rpm (no-load 3120 rpm) (mot.mjs). cad's loads.mjs:192 and gait.mjs:46 take `performance(...).motor.torque` at the working speed as the torque available.
- Impact: a gimbal motor run fast is credited with its full rated torque near zero torque speed; the margin check passes. (The servo case is softened by the documented "work it at under half" and cad's 2x warn.)
- Fix: give the bldc rule set its winding resistance and use the line; or fall linearly from Kt I to 0 at Kv V, marked an estimate.

### F6 (medium, reproduced) motorModel's `change` values are not checked: a string, negative or NaN figure flows through to performance
- Where: packages/motors/motors.mjs:96-100.
- Repro (mothostile.mjs): `{ holding_torque: -0.5 }` gives output torque −0.354 N m; `{ inductance: NaN }` gives torque NaN (serialised null) at 100 rpm; `{ holding_torque: '0.5' }` is coerced by arithmetic; `{ body_length: -5 }` is kept in the body. No error or finding.
- Impact: the README's "measure yours and say so" path is exactly where users type values; a sign or unit slip yields a nonsense margin, not a refusal.
- Fix: check each changed figure against its rule's unit (number above 0 for sizes/torques/currents; known strings for kinds).

### F7 (medium, reproduced) compoundPlanetary picks the nearest ratio whatever its size: a 138 mm gearbox over a 69 mm one 0.75% off
- Where: packages/gears/planetary.mjs:141 (sort by `off`, then rim); same pattern planetary.mjs:55.
- Repro (comp.mjs): `compoundPlanetary({ module: 1, ratio: 44, printInPlace: true })` returns 63/33/30/129/126, rim 137.6 mm, 44.000:1; with `size: 80` it returns 18/21/18/60/57, rim 68.6 mm, 44.33:1 (the set the README describes). The small set is not in `others` (the five next are 116 to 170 mm). `planetary({ module: 1, ratio: 7, planets: 4 })` returns a 64/144/352 set (rim about 360 mm) 7% off.
- Impact: a maker who asks for a ratio gets a gearbox twice the size (eight times the plastic) for a ratio difference they cannot feel; the default output is not what the README shows.
- Fix: treat ratios within a tolerance (say 1 to 2%) as equal and prefer the smaller rim; list the smallest acceptable set in `others`.

### F8 (medium, read + reproduced) Tests are strong on geometry but miss every failure found here; motor performance tests restate the formula
- Where: packages/gears/test.mjs:98-126 (mesh: the 30.5 mm case asserts only `mesh.centre` warn, line 109, never the contact ratio there); no test of shifted-pair tip clearance, of contact() on a small-gap ring, of wormModel/planetaryRatio with bad input. packages/motors/test.mjs:166-184 computes the corner speed with the same expression as motors.mjs:367 and checks the code against it; no datasheet curve point, no brushless or servo speed dependence; drivers test (221-238) never checks the TMC2209 or its RMS/peak meaning.
- Good: gear tests check the flanks independently (every flank normal tangent to the base circle, test.mjs:43-58), a hand-worked contact ratio (1.635), phase by polygon overlap including a half-pitch negative case, and Lewis by hand.
- Fix: add the repros from F1 to F6 as negative tests; pin one stepper and one DC point to a published curve.

### F9 (low, reproduced) wormModel checks almost nothing past module and starts
- Where: packages/gears/worm.mjs:20-36, 42-64, 81-91.
- Repro (hostile.mjs): `friction: -1` gives efficiency −0.115; `friction: NaN` gives NaN and `locks: false`; `pressureAngle: 60` accepted; `backlash: -1` accepted; `worm({ bore: -3 })` and `bore: '3'` draw; `wormMesh({ module: 1 })` with no wheel throws "Cannot read properties of undefined (reading 'teeth')". The core module refuses all of these by name (core.mjs:43-69).
- Also: `wormMesh` reports "it locks" as a `pass` on μ 0.25, an estimate, without saying so in the finding; a printed worm can creep back under vibration.
- Fix: reuse core's `common()` checks; mark the lock finding as resting on an estimated μ.

### F10 (low, reproduced) planetaryRatio returns a number for a member that is not one
- Where: packages/gears/planetary.mjs:16-21.
- Repro: `planetaryRatio({ sun: 18, ring: 72 }, { held: 'moon', input: 'sun', output: 'carrier' })` returns 0; `{ held: 'ring', input: 'sun', output: 'sun' }` returns 1. `compoundRatio` with equal rings returns Infinity, `compoundEfficiency` 0, both silently.
- Fix: refuse unknown or repeated members by name, as planetary() does.

### F11 (low, read) Barth's factor is labelled "cut profile" but is Shigley's cast-iron, cast-profile form
- Where: packages/gears/core.mjs:601 and 618; README formula table ("Velocity factor (Barth, cut profile) ... Shigley, eq. 14-4b").
- Reference: Budynas and Nisbett, Shigley's 10th ed., eqs. 14-4a K_v = (3.05 + V)/3.05 (cast iron, cast profile) and 14-4b K_v = (6.1 + V)/6.1 (cut or milled profile).
- Impact: conservative (larger K_v), so no unsafe number; the citation is wrong. Fix: correct the label, or switch to 14-4b and say why.

### F12 (low, suspected) Some motor variant figures disagree with the commonly published ones
- nema17 variant 17HS4401 (rules/nema17.json): 1.5 A, 1.8 Ω, 4.2 mH; the widely published StepperOnline/generic 17HS4401 sheet gives 1.7 A, 1.5 Ω, 2.8 mH. This moves the stepper corner speed (L·I 6.3 against 4.76 mH·A, 32%). The cited page (market.samm.com) is a script page I could not read.
- nema17 base (17HS19-2004S1): resistance 1.6 Ω; StepperOnline's listing gives 1.4 Ω as I recall it (the cited maritex PDF returned 404 on 27 Nov).
- 28byj48: pull_in_torque 34.3 mN m is the datasheet's figure at 120 Hz; performance holds it flat to the 600 Hz pull-in rate (motors.mjs:358-362), slightly optimistic at the top end.
- Fix: re-read the sources and note the test frequency on the 28BYJ figure; the cited maritex URL is dead, so cite the StepperOnline PDF itself.

### F13 (low, reproduced) Doc and type drift
- gears README says "No dependencies but JSCAD"; package.json depends on @rulecad/fea (tooth.mjs).
- tooth.mjs:16 JSDoc says `cells` defaults to 16; the code (line 18) and README use 32.
- core.d.mts:145 types `mesh`'s options as `{ centre?: number }`: `width` (needed for the overlap ratio) is a type error for a TypeScript user; the result is `any`.
- motors README: "4.8 mm over its flat"; the printed result and boreModel give 4.7.
- `shown(NaN)` prints "got null" (core.mjs:44, motors.mjs:50): `gearModel({ module: NaN })` says "(got null)".
- gearModel with `backlash: 3` says "come to a point ... less profile shift (0 now)": the cause is the backlash.
- powerBudget's `duty` is accepted and averaged but the supply check ignores it (100 W at duty 0.1 against 2 A at 24 V fails); `setting(undefined, 1)` is a TypeError.

## What is good (keep it)
- The involute geometry is right and checked against the textbook: on a 20/40 pair at module 1 the kit gives d 20/40, d_b 18.7939/37.5877, d_a 22, d_f 17.5, a 30, ε 1.6352 (hand: 1.635); the drawn flank points sit on the involute to 1.8e-5 mm (hand.mjs); KHK's shifted example (m 3, z 12/24, x 0.6/0.36) gives α_w 26.0886° and a 56.4999 mm exactly.
- Planetary layout is genuinely in phase: four layouts (5:1, 4:1, 4 and 5 planets) placed as full outlines show zero overlap points against the sun and ring (plan.mjs). Willis ratios check by hand for all four held/input combinations.
- compoundEfficiency is exact, not an approximation, for ρ < 1: (1 − ρ)/(1 − η0 ρ) rearranges to the code's each/(1 + (1−η0)ρ/|1−ρ|) (derived by power balance in the carrier frame).
- Worm efficiency matches Shigley eq. 13-46 (27% for one start at 5.71°, μ 0.25, by hand 26.6%); Lewis stress matches by hand (29.97 MPa); Shigley Table 14-2 Y values are transcribed exactly; toothStress reads 1.334 and 1.248 times Lewis for 18 and 40 teeth (README's claim), consistent with AGMA's J for tip loading.
- Errors name the parameter, the value and the fix ("12 teeth at 20° are undercut ... give a profile shift of at least 0.30, or 17 teeth or more"; "nema17's holes are tapped M3 ... give M3"); motor names get "did you mean".
- Every default and motor figure carries a kind (spec, community, estimate, derived, measured) and a source, and `performance().rests` reports which kinds an answer rests on. Backlash, chamfer, tip round, module floor, print gap and mesh efficiency are all marked estimates until the sampler is measured.
- Rule values checked against sources: Pololu 1101 (fetched: 310 rpm, 1.7 kg cm, 1.6 A, 100.37:1) exact; A4988 gain 1/(8 x 0.068) = 1.838 and the 0.05/0.1 Ω variants; DRV8825 Imax = 2 Vref, 8.2 to 45 V, 1.5/2.2 A; TMC2209 0.71 A/V by its formula, 4.75 to 29 V; SG90 and MG90S 1.8 kgf cm = 0.1765, 0.1 s/60°; 28BYJ-48 50 Ω, 5.625°/64, 34.3 and 58.8 mN m; 17HS19-2004S1 2 A, 3 mH, 59 N cm, 82 g cm².
- All README examples (gears: 14 printed values; motors: 4 lines plus driver and power examples) reproduce exactly.

## References used
- ISO 21771 / KHK Gear Technical Reference: profile shift, working pressure angle, centre distance, tip shortening, internal gear formulas, worked example m 3, z 12/24, x 0.6/0.36.
- Dudley, Handbook of Practical Gear Design: contact ratio at an operating centre distance.
- Budynas and Nisbett, Shigley's 10th ed.: Lewis equation, Table 14-2, eqs. 14-4a/b, worm efficiency eq. 13-46.
- Power balance in the carrier frame for the Wolfrom stage efficiency (own derivation).
- Pololu product 1101 page (fetched 27 Nov); Pololu A4988/DRV8825 carrier pages, BigTreeTech/FYSETC TMC2209 pages, 28BYJ-48, SG90, MG90S datasheets (from knowledge).

## Coverage
- Read fully: gears/{gears,core,planetary,contact,tooth,worm}.mjs, gears/README.md, motors/{motors,drivers,diagram}.mjs, motors/README.md, gears/test.mjs lines 26-160 and 313-420, motors/test.mjs lines 166-204, cad/lib/assembly.mjs 440-520 (how cad calls contact()).
- Skimmed: gears/diagram.mjs (first 30 lines), the rest of both test files (names only), the motor/driver rule sets (all values printed by a script), package.json files, core.d.mts and tooth.d.mts.
- Not covered: compoundPlay's formula derivation; the bevel gear's Tredgold mapping geometry; helical/herringbone solids beyond hand rules; the diagrams' SVG output; mount() solids (relied on the package's volume tests); rules package's check tooling; the cad-side motor drive checks beyond noting they call performance().
- Experiments: about 20 scripts in scratch/gears-motors/.

REPORT COMPLETE
