# frames-motion review (packages/frames: printed, printing, jig, guide, rods, belts, wheels, services, panel, door)

Files finished reading: belts.mjs, rods.mjs, guide.mjs, wheels.mjs, printed.mjs, printing.mjs, panel.mjs, door.mjs, services.mjs, jig.mjs (all ten, in full).
Status: review complete (see the end).

## Findings (most severe first will be sorted at the end)

### F1 (medium, robustness, reproduced) An unbounded belt tension runs the process out of memory
- Where: packages/frames/belts.mjs:89-93 (tensionOf accepts any T > 0), :191-192 (clamp teeth n = ceil(T*margin/perTooth), clamp length L = 2 n pitch), :224-225 (the channel's wave is drawn at pitch/8 steps along L).
- Repro: `beltLayout('2020-misumi-hfs5', { beam: 400, rail: {from:30,length:300,width:12,height:8}, carriage: <MGN12H carriage>, tension: 1e6 })` (scratch/frames-motion/hostile.mjs). Node ran 110 s and died: "FATAL ERROR: Ineffective mark-compacts near heap limit ... JavaScript heap out of memory" at about 2 GB.
- Why: tensionOf only checks T > 0; the clamp is sized to mesh enough teeth for T (13,000+ teeth, a clamp kilometres long) and its toothed wave is tessellated at 1/8 pitch before any geometry limit is checked. No check against the belt's own rated_tension (173 N) or breaking_strength (556 N), both in gt2-belt-6.json and carried into the layout (sets.belt.rated, .breaking).
- Impact: a typo or a units slip (N vs mN) in a design hangs or kills the cad process; in a shared or served workspace it is a cheap denial of service.
- Fix: refuse a tension above the belt's breaking strength (and warn above rated_tension) in tensionOf, which has the belt's set to hand via setsOf; cap clamp length at the carriage length or the bed and refuse past it.

### F2 (medium, correctness/api, reproduced) frames' belt drive never holds the tension to the belt's own limits; only cad does
- Where: belts.mjs:65-66 reads rated_tension, min_static_tension, breaking_strength into the layout and nothing in belts.mjs uses them. The check exists only in packages/cad/lib/guides.mjs:441 (slack >= least, tight <= rated).
- Repro: beltLayout(..., { tension: 5 }) (under Gates's 9.3 N least static tension) returns with every finding pass/info (`[5,["pass:fitting.margin"]]`). tension: 500 (2.9x rated, 90% of breaking) is refused only because the larger stretch pushes the idler block onto the rail, not because of the belt.
- Impact: a JavaScript developer using @rulecad/frames alone (one of the three audiences) gets a belt layout with no word that the tension is outside the belt maker's range; only the cad command catches it.
- Fix: emit belt.tension findings in beltLayout (slack and tight side at the layout's tension, against least and rated), and keep cad's as the dynamic one with the acceleration force.

- Also in F1's class: `runClips(1e9)` returns 10,000,001 clips; `runClips(1000, { pitch: 1e-6 })` ran out of memory (FATAL ERROR: CALL_AND_RETRY_LAST Allocation failed, heap at about 570 MB under --max-old-space-size=1200). services.mjs:390-395 has no upper bound on count.
- Addendum to F2 (reproduced): the same holds for the belt's alignment and its cut length. `beltLayout(..., { across: 50 })` returns line 7.378 degrees against BELT_DEFAULTS.line 0.25 with no finding (cad/lib/guides.mjs:449 is the only check). `beltLayout(..., { cut: 100 })` returns idler.offset -355 mm against 22 mm of room, and `cut: 5000` offset +2098 mm, with no finding (cad/lib/guides.mjs:451-452 is the only check). BELT_DEFAULTS.line and .accel are defined in frames but used only by cad.

### F3 (medium, correctness/robustness, reproduced) rodMargin passes NaN, strings and empty loads; the other two margin functions refuse them
- Where: packages/frames/rods.mjs:463-474. No validation of `load` (compare guide.mjs:142-143 carriageMargin and wheels.mjs:255-256 wheelMargin, which refuse bad loads by name).
- Repro (scratch/frames-motion/hostile.mjs), m = rodCarriageModel('2020-misumi-hfs5', {}):
  - rodMargin(m, { force: [0, NaN, 0], moment: [0,0,0] }) => { bearings: [{radial: null, ratio: null} x2], margin: null, level: 'pass' }
  - rodMargin(m, { force: ['1', 0, 0], moment: [0,0,0] }) => level 'pass'
  - rodMargin(m, { force: [], moment: [] }) => level 'pass', ratios null
  - rodMargin(m) => TypeError: Cannot read properties of undefined (reading 'force')
- Why: a NaN ratio makes `worst.ratio > 0` false, so margin = Infinity and level 'pass'. It also reads SETS[m.bearing] only, so a bearing given in given.sets crashes it.
- Impact: a computed load that went NaN upstream (a missing mass, a bad anchor) is reported as a passing bearing check: a check passing what it should refuse.
- Fix: reuse carriageMargin's `ok()` guard; treat any non-finite ratio as a refusal; add a negative test.

### F4 (medium, correctness: missing engineering checks, read + computed) Rod guides and lead screws have no deflection, whip or buckling check anywhere
- Where: packages/frames/rods.mjs (rodsLayout, rodCarriageModel, rodMargin); packages/cad/lib/guides.mjs:120-175 builds rods of any `length` with no span check. grep for sag/deflect/critical/whip/buckl over frames and cad/lib finds only the beam sag in guide.mjs:225 and frameprint.
- What is checked: each LM8UU against its 400 N static rating only. What is not: the 8 mm rods' deflection between the two holders, the lead screw's critical (whip) speed, and its column buckling under the axial load.
- Hand numbers (Roark table 8.1 case 1e, simply supported, centre load): an 8 mm steel rod, I = pi d^4/64 = 201 mm^4, E = 210 GPa, spanning 500 mm with 25 N on it (the 50 N ROD_DEFAULTS.load shared by two rods) deflects 25 x 500^3 / (48 x 210000 x 201) = 1.54 mm; at 300 mm, 0.33 mm. rodMargin(m, { force: [0,0,-50], moment: [0,0,0] }) passes with margin 16 while the carriage drops 1.5 mm. For the screw (Thomson's critical speed, n = 1.21e8 x d_root x f / L^2 rpm in mm, simply supported f = 1): the T8's 5.5 mm root at 1000 mm whips at about 665 rpm, 89 mm/s at the 8 mm lead, which a NEMA 17 reaches.
- Impact: the maker building a long Z or X axis on rods gets a passing set of parts and a carriage that sags or a screw that whips; nothing says so.
- Fix: a rods.span finding from the stretch length (both rods as simply supported beams under the carriage's load, against a sag limit such as 0.1 mm), and screw.whip and screw.buckling findings (Euler with the 608 supports as pinned ends) wherever the screw's length is known (cad's guide), each citing its formula.

### F5 (medium, correctness: missing check, read) No guide reports a life; the dynamic ratings are read and never used
- Where: guide.mjs:95 carries C (dynamic_rating) into carriage.ratings; rods.mjs:126 carries the LM8UU's C; carriageMargin (guide.mjs:139-148) and rodMargin (rods.mjs:463-474) use only C0 and the static moments; wheelMargin has no life either; belts have no life or tooth-load-per-tooth check.
- Reference: HIWIN MG catalogue, rated life L = (C / P)^3 x 50 km (fH, fT, fW factors); the same form for linear bushes (Misumi/THK, 50 km basis).
- Impact: a static margin of 2 says nothing about wear life on a machine that runs; the owner's own brief names life. A JS developer reading `ratings.C` expects it to be used.
- Fix: carriageMargin and rodMargin return life_km = (C / P_equivalent)^3 x 50 with a load factor, as an estimate, and a finding when it is under a stated duty (km of travel given).

### F6 (low, robustness/usability, reproduced) beltLayout does not check its rail and carriage objects; errors then name internal options
- Where: belts.mjs:326-327 checks only that beam is a number and rail and carriage exist.
- Repro: `rail: {}` throws "beltIdlerModel: across and stretch are mm (got -2.256, null)", naming a function and options the caller never used; `idlerAt: 'x'` gives the same message; `rail.length: NaN` returns a layout whose idler.room.a is null; `carriage.travel: -5` is accepted (21 samples run backwards); `beltLayout(profile, null)` throws TypeError "Cannot read properties of null (reading 'given')" though options() was written to take `o ?? {}`.
- Fix: validate rail {from, length, width, height} and carriage {top, width, length, holes, thread, rest, travel} up front, by name, as railModel does.

### F7 (low, correctness: missing check, read) Panels are never checked for deflection; the clip pitch is one figure for every sheet
- Where: panel.mjs:131-154 (panelModel: size, mass, a stocked-thickness warning only); PANEL_DEFAULTS.pitch 150 mm (panel.mjs:47), applied by cad/lib/panels.mjs:113 to every sheet and thickness alike. Its source says "a 3 mm sheet between clips this far apart does not lift visibly", an estimate for one thickness.
- Impact: a 1 mm polycarbonate panel and a 10 mm acrylic one get the same clip count; nothing says how far a panel bows under the 30 N hand load each clip is sized for. Low, since it is labelled an estimate.
- Fix: scale the pitch with sheet stiffness (E t^3), or report a plate-strip deflection between clips (Roark table 11.4) against a stated limit.

### F8 (low, usability, reproduced) A gasket strip strained 4x past its limit only warns, and the message reads backwards
- Where: panel.mjs:356-363 (warn, not fail, under the 2x margin); panel.mjs:105 (closing(): the same "N times under" wording for every failing part).
- Repro: gasketStripModel({ gap: 2, length: 100 }) => strain 7.6% against PETG's 1.9%, margin 0.25, level warn, text "its walls bend to a strain of 7.6%, 0.25 times under PETG's 1.9%". hingeModel(P, { sheet: 3, load: 1e4 }) fails with "0.27 times under PLA's ...".
- Fix: say "N times over" when the margin is under 1; make the gasket fail under 1 as every other printed part does.

### F9 (low, correctness, reproduced) The belt clamp's screws are shortened to a shallow carriage thread with no warning that they now engage too little
- Where: belts.mjs:198-203 (into = min(steel's need, depth)).
- Repro: beltClampModel({ carriageHoles, thread: 'M3', carriageDepth: 1, ... }) => M3x5 screws 1 mm into the carriage, where engagement() asks 3 mm of steel; findings are info and pass only.
- Fix: warn (fitting.screw) when into < need, naming the depth and the need.

### F10 (low, docs, read/reproduced) Small mismatches between JSDoc, README and code
- door.mjs:53 JSDoc "pin: the pin's thread (default M3)"; DOOR_DEFAULTS.pin is M4 (door.mjs:32) and the README says M4.
- guide.mjs:30 GUIDE_KINDS "Only rails are built yet; wheels, rods, sliders, screws and belts follow" though wheels.mjs, rods.mjs and belts.mjs ship.
- README.md:1056 "L.plate.grams, L.clamp.grams, L.block.grams // 17.4, 4.4 and 18.6 g"; the code gives 17.39, 4.53, 18.56 (reproduced).
- belts.mjs:177 beltClampModel's JSDoc omits carriageDepth, which options() accepts and beltLayout passes; rodsLayout accepts printer (rods.mjs:104) but its JSDoc omits it.
- Every model's @returns is `{object}`, so the generated .d.mts files (e.g. belts.d.mts) type each result as `object`: a TypeScript user gets no help with the many fields the README documents.

### F11 (low, api, reproduced) wheelPlate defaults to the fitted pose where every other printed part defaults to its print pose
- wheels.mjs:221: pose 'print' must be asked for; beltPlate, rodHolder, hinge, latch and the rest return the print pose by default. Run through printcheck as returned, wheelPlate(m) fails print.off-bed ("lowest point is at z = 1.5 mm"), while wheelPlate(m, { pose: 'print' }) is clean.

### F12 (low, maintainability, measured) Dense lines and copied helpers
- Of the 3,639 lines in scope, 495 are over 200 characters; the longest is 1,064 (printing.mjs). Whole sizing chains (geometry, load, margin and finding text) sit on single lines, e.g. belts.mjs:124 and rods.mjs:117-125.
- isNum, shown, mm, r3, up, finding, rule, setOf, known, fig, keep, prism are re-declared in each of the ten files (about 90 copies; rods.mjs and belts.mjs 12 each), and keep() is identical in rods.mjs:442 and belts.mjs:88.
- Impact: reviewing or changing a formula means parsing a 400-character line; a fix to shown() or rule() must be made ten times.
- Fix: one internal util module; break sizing chains into named steps (no behaviour change).

### F13 (low, correctness, outside scope but read through the rule set) cad's lead-screw efficiency is not the t8-screw set's formula
- packages/rules/t8-screw.json efficiency_note: eta = tan(a) / tan(a + atan(f / cos 15 deg)), a at the pitch diameter 7 mm; it gives 66% (lead 8), 52% (lead 4), 36% (lead 2) at f = 0.15, which I confirmed by hand. cad/lib/motors.mjs:67 uses the outside diameter (8 mm) and no flank angle: 64.7%, 50.3%, 34.2%. frames passes only `L.screw.d` (the outside diameter) and no pitch_diameter (rods.mjs:128), and cad falls back to friction 0.2 where a set gives none, against the set's 0.15. The self-locking verdicts agree for all three leads. Small numbers, but two formulas for one figure.

### F14 (low, tests, read) What the tests leave out
- Strong: the belt test derives each number by hand in its comments (path 810.296 = 2 x 386.15 - 2 + pi x 12.731), the wheel test recomputes the Hertz rating independently, every printed part goes through printcheck with no warnings allowed (test.mjs:861), and refusals are asserted by message.
- Missing: no negative numeric input for rodMargin, wheelMargin or carriageMargin (F3 would have been caught); no tension outside the belt's range (F1, F2); no test of beltPath with unequal pulleys (I checked it: exact, below); every printability test is at the default sizes (I ran 18 non-default parts: all clean, below).

## Assessment

The motion and printed-parts half of @rulecad/frames is careful, well-sourced work. Every model takes rule sets by name, refuses wrong combinations in plain words that say what would fit (a smooth idler under Gates's 25.4 mm, a pulley bore that is not the motor's shaft, a rail that starts under the motor plate, a T-slot with no V track), and returns findings in the kit's one shape with every working figure named, kinded and sourced (BELT_DEFAULTS, ROD_DEFAULTS, WHEEL_DEFAULTS and the rest). The formulas I checked are right: the belt path is exact against the closed-form open-belt length, the Hertz wheel rating matches Roark, the beam sag, cantilever stops and snap keys match their textbook forms, and the printed-section raster agrees with the exact polygon to 0.1%. Printability holds well beyond the tested defaults: 18 non-default parts all passed printcheck clean.

What holds it back is where the checks stop. Several engineering limits the owner named are not computed at all: rod deflection between holders, lead-screw whip and buckling, any guide's life, and panel deflection. The belt's own limits (tension range, alignment, tensioner room) are enforced only by the cad command, so a developer using frames alone gets silent layouts. Unbounded inputs can exhaust memory (tension, clip pitch). rodMargin passes NaN loads. The code is dense: very long lines and helpers copied into every file make it costly to review.

## Strengths worth protecting
- Refusals name the cause and the remedy, e.g. "the motor's plate takes the first 23 mm of the face, and the rail starts 10 mm along it: start the rail at 24 mm or more" (belts.mjs:344), "wheels are refused ... a plain T-slot with no V track ... a rail (kind rail) or a printed slider (kind slider) guides instead" (wheels.mjs:96).
- Every assumption is a named rule with kind and source (BELT_DEFAULTS etc.), and each model returns `rests` listing what its answer leans on, with estimates flagged as estimates in the finding text.
- The belt path (belts.mjs:385-394) is exact: it matches the closed-form open-belt length to 1e-12 for equal and unequal pulleys, and its length does not depend on where the carriage is when across = 0.
- The printability claim is real: 18 non-default variants (16T pulley at 40 N, LM8LUU carriage, NEMA 14 plate, 80 mm fan mount, 6 mm door hinge, mini 3-wheel plate and others) pass printcheck with no warnings.
- The tests derive numbers by hand in their comments and check refusals by message (test.mjs:1418-1496); the full frames test file passes 77/77 at e71ed25.
- README's Formulas table (README.md:1412-1513) gives each model's formula and its reference, which made verification quick.
- Input checks on most model options are thorough and specific (railModel, wheelsModel, panelClipModel, hingeModel refuse 0, negative, NaN and strings by name).

## References used for the formula checks
1. Belt length: open-belt geometry, L = 2 sqrt(D^2 - (R - r)^2) + R (pi + 2 b) + r (pi - 2 b), b = asin((R - r)/D) (Shigley's Mechanical Engineering Design, flexible elements). beltPath matched to 1e-12 (scratch/frames-motion/beltcheck.mjs); the layout's 810.296 mm equals 2D + pi d - gap = 810.299 (pulley pd 12.73 vs idler 12.732).
2. Hertz line contact, Roark's Formulas for Stress and Strain table 14.1 case 2b: p_max = 0.798 sqrt(w / (K_D C_E)), which reduces to the kit's p = sqrt(F E* / (pi R l)). Recomputed the solid V-wheel flank load by hand: 26.2 N, radial 37.06 N, as the kit. The kit's choice of the rolling radius rather than the cone's normal curvature (r / cos 45) errs low by sqrt 2, as its WHEEL_DEFAULTS.curvature says; using Delrin's 1%-deformation compressive stress as the contact limit is also conservative.
3. Beam sag, Roark table 8.1 cases 1a/2e: railTerms on a 400 mm 2020 with 2 kg: 0.0598 mm by hand, 0.06 by the kit.
4. Cantilever tip stiffness and root stress (drill guide stop 4 F h^3 / (E W t^3); rail-jig snap 3 E t d / (2 l^2)): checked by hand against F L^3 / (3 E I) and sigma = M c / I.
5. Lead-screw efficiency (t8-screw.json, igus / PBC Linear): eta = tan(a) / tan(a + atan(f / cos 15)), recomputed: 66.1%, 52.4%, 36.4%; self-locking for the 2 mm lead only.
6. printedSection: the raster's solid inertia 10,357 mm^4 against the exact polygon's 10,367 mm^4 (section()), 0.1%.
7. Rod deflection (F4): Roark table 8.1 case 1e, 1.54 mm for an 8 mm rod over 500 mm at 25 N. Screw whip (F4): Thomson's critical speed n = 4.76e6 d f / L^2 (inch units), converted to mm.
8. Life (F5): HIWIN MG catalogue rated-life formula L = (C/P)^3 x 50 km.

## Coverage
- Read fully: printed.mjs, printing.mjs, jig.mjs, guide.mjs, rods.mjs, belts.mjs, wheels.mjs, services.mjs, panel.mjs, door.mjs; the frames tests for rails, wheels, slider, rods, belts (test.mjs:1227-1496); README guides and belts sections (885-1094).
- Skimmed: README formulas table, the other frames tests in scope (panels, door, services, jigs, printed beams) by name and helper; rule sets gt2-belt-6, pulley-gt2-20, idler-gt2-toothed-20, rod-8, rail-mgn12, v-wheel-solid, v-wheel-mini, t8-screw; cad/lib/guides.mjs and motors.mjs where they hold the belt and screw checks.
- Not covered: fitting.mjs's shared helpers (sold, slotSide, the FE in fitting.mjs:178-218) beyond what the scope calls; splice() geometry beyond its model; the jig solids' fitted transforms; d.mts beyond belts.d.mts; the cad command end to end on a guide workspace; no test file was run (logs read: 77/77 pass at e71ed25).
- Experiments: 12 scripts in scratch/frames-motion/ (readme, hostile, hostile2, gasket, beltcheck, section, sag, printable, clamp, spool), plus greps. Two of them ran out of memory on purpose-found inputs (F1); I should have capped the heap first.

REPORT COMPLETE
