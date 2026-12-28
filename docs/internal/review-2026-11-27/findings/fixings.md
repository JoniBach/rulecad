# Review: @rulecad/fixings (unit: fixings)

Progress: finished. Read fully: model, threads, strength, holes, seats, hardware, bolts, snaps, magnets, pins, fixings (index); README first 130 lines and every code example run; test.mjs sections for strength/length read, the rest by test name. Skimmed: draw.mjs.

## Assessment

@rulecad/fixings is the strongest kind of package this kit has: every number comes from a rule set with a source, a kind and a date, names parse with a written grammar and helpful refusals, and the README is accurate (all 15 code examples run and print what they say). The standard data checked against ISO/ASME tables is right everywhere I looked. Where it falls down is the joint sums that go beyond look-ups: screwLoad recommends a preload at the thread's estimated breaking load, the printed bolt and the printed-thread pair are judged on the standard's tooth while the drawn tooth overlaps 7-45% of it, a snap pin's strain is never judged, and seating uses the wrong bearing diameter. Each is a few lines to fix and each needs a negative test. The code itself is very dense (313 lines over 200 characters), which will slow anyone but its author.

Tests: packages/fixings/test.mjs passes 69/69 at e71ed25 (/tmp/rulecad-review/tests-e71ed25/). 704 asserts, many against hand-worked sums written out in comments (stripping, preload, seating, screwLoad, annular snap from the Bayer guide's lamp cover, tubeRing against Hetenyi's textbook cases): a model of how to test engineering code. What they do not test: preload against strip with a small load (F1), the drawn overlap in a printed bolt (F2/F3), snap-pin strain limits (F4); the hex-head seating test pins the flats as the bearing diameter (F5).

## Rule data checked against standards (by hand, from published tables)

All of these agree with the standard (value in the rule set = table value):
- Coarse pitches ISO 261/724 M1.6..M12 (0.35, 0.4, 0.45, 0.5, 0.7, 0.8, 1, 1.25, 1.5, 1.75); fine pitches M8x1, M10x1.25, M12x1.5.
- Tap drills (ISO 2306 / usual practice d - P): M1.6 1.25, M2 1.6, M2.5 2.05, M3 2.5, M4 3.3, M5 4.2, M6 5.0, M8 6.8, M10 8.5, M12 10.2.
- ISO 273 clearance fine/medium/coarse, all ten sizes (e.g. M3 3.2/3.4/3.6, M8 8.4/9/10, M12 13/13.5/14.5).
- ISO 4762 socket cap dk/k/s, all ten sizes (M3 5.5/3/2.5, M5 8.5/5/4, M12 18/12/10).
- ISO 7380 button dk/k/s M3..M12 (M3 5.7/1.65/2, M6 10.5/3.3/4, M12 21/6.6/8).
- ISO 10642 countersunk dk(theoretical max)/k/s M3..M12 (M3 6.72/1.86/2, M8 17.92/4.96/5).
- ISO 4017 hex head s/k (M10 s16, ISO not DIN 17), ISO 4032 nut m (M3 2.4, M5 4.7, M8 6.8, M12 10.8).
- ISO 7089 washers d1/d2/h all ten sizes; ISO 4026 set screw keys and flat point dp.
- ISO 898-1 class 8.8 proof stress 580 MPa (d <= 16); A2-70 0.2% stress 450 MPa.
- DIN 562 square thin nuts (M10 16, the 2013 edition, with the older 17 noted in the rule).
- DIN 985 lock nut heights; M10/M12 flats 17/19 (DIN, noted in the rule as against ISO 10511's 16/18).
- Unified: majors (#4 .112 in, #6 .138, #8 .164, #10 .190, 1/4, 5/16, 3/8), pitches 1/n, tap drills (#43, #36, #29, #25, #21, #7, F, 5/16), 82 deg flat heads, ASME B18.3 socket heads (#4 .183/.112, 3/32 key; 1/4 .375), A574 proof 140 ksi = 965 MPa.
- Trapezoidal ISO 2904: H1 = 0.5P, ac 0.15/0.25/0.5 by pitch, h3 = H1 + ac, D4 = d + 2ac, D1 = d - P, crest 0.366P.
- ISO 68-1 basic profile: H = 0.866P, 5/8 H tooth, crest P/8 (ext) and P/4 (int), d2 = d - 0.6495P, d1 = d - 1.0825P.
- ISO 898-1 stress area As = pi/4 (d - 0.9382P)^2 (M3 5.03 mm2, proof load 2.92 kN = table); unified 0.9743/n.

Verdict on the data: every value checked (well over 100) matches; sources are cited per figure with date and kind.

## Findings (added as found)

### F1 (high, reproduced) screwLoad tells the user to tighten a screw in plastic to 97-99% of the thread's estimated stripping load, and passes it
- Where: packages/fixings/strength.mjs:350 (`F = min(o.most, 0.75 P, st.strip - want * T)`), margins at :355.
- Repro (scratch/fixings/probe5.mjs):
  `screwLoad('M3', { tension: 0, shear: 30, depth: 6, material: 'pla' })` -> preload 1100 N at 0.66 N·m, strip 1114.1 N (ratio 0.987), margin 52.01, findings pass, pass.
  `screwLoad('M3', { tension: 1, depth: 6, material: 'pla' })` -> same 1100 N / 1114 N, margin 14.1, pass.
  `screwLoad('M3', { tension: 5, depth: 8, material: 'petg' })` -> 850 N / 876 N (0.970), margin 5.22, pass.
- Why it is wrong: the load margin (fixings.load_margin, 2x) is applied only to the external pull, never to the preload; the
  preload is chosen as "the most that leaves the thread twice the pull", so with a small pull the recommended torque takes
  the thread to its estimated breaking load. The same package's stripping() says of that estimate "halve it for a load
  that matters, or test it" (strength.mjs:114). Torque scatter (the package's own nut_factor rule: 25-35%) alone puts
  half of all tightenings past the strip load. VDI 2230 and every machine-design text size the preload with the
  thread's (and the clamped part's) strength divided by a margin, and treat the torque scatter (alpha_A) explicitly.
- Impact: a maker following the "torque to tighten to" strips the printed thread on assembly; an agent reads "pass".
- Fix: cap the chosen preload at strip / load_margin (and at most / load_margin for the seat), report the thread's margin
  as strip / (Fp + T), and say the scatter. Add a test that the recommended preload is at most half the strip load.

### F2 (high, reproduced) printedBoltModel's stripping load uses the standard's full tooth while the drawn pair overlaps by 15-45% of it: breaking load overstated, wrong failure mode
- Where: packages/fixings/bolts.mjs:66-67 (`boltArea = 0.75 * PI * D1 * depth`, D1 the basic minor) against the drawn thread from threadModel (threads.mjs:168-170).
- Repro (scratch/fixings/probe7.mjs): for each printed bolt, the tooth width of the bolt at the shear plane actually drawn (the
  mate's crest radius: crest + overlap (tan 30 + tan 45)) against the 0.75 P assumed:
  - M6x20 hex printed: overlap 0.08 mm of the standard's 0.541 (15%); tooth 0.251 mm wide at the plane vs 0.75 mm assumed;
    strip area 60.25 mm² reported vs about 22 mm² drawn (2.74x). Reported breaking 681.8 N "pulled apart across its root";
    with the drawn area the teeth shear at about 495 N first.
  - M8x20 hex printed: overlap 0.163 of 0.677; area 106.5 vs about 50 (2.12x); strip 2398 N reported, about 1130 N drawn,
    which is below the 1272.7 N tension figure, so `governs` is wrong too.
  - M8x20 into a steel nut: 1.51x. M10x30: 1.84x.
- Reference: the thread-shear area is pi D Le times the tooth width at the shear diameter (Machinery's Handbook, thread
  stripping; the 0.75/0.875 factors are that width at basic sizes, valid only for a full-depth engagement).
- Impact: the bolt's quoted breaking load and its load margin are 1.4-2.7x high for the small printed bolts the kit offers; the "pass" on a load can be a fail.
- Fix: compute the shear area from the drawn overlap (both members as drawn), as threads.mjs already knows it; test it against a hand sum.

### F3 (high, reproduced) A printed thread pair is allowed to engage by a few hundredths of a millimetre: the overlap finding is only "info", and printedBoltModel drops it
- Where: packages/fixings/threads.mjs:201 (level `overlap > 0 ? 'info' : 'fail'`), bolts.mjs:58 (`t.findings.filter((f) => f.code !== 'thread.overlap')`).
- Repro (scratch/fixings/probe6.mjs), threadModel with the kit's X1C, printed mate:
  M6 overlap 0.08 mm of 0.541 (15%); M8 0.163 (24%); M12 0.328 (35%); Tr8x8(P2)/T8 0.067 mm of 1.0 (6.7%);
  `threadModel('M5', { length: 20, printer: { layer: 0.1, line: 0.3 } })` overlap 0.014 mm of 0.433 (3%).
  All come back with `thread.printable` pass and `thread.overlap` info; printedBoltModel's findings list contains no overlap line at all.
- Why it matters: the overlap is smaller than the printer's own hole compensation (x1c.hole_comp 0.1 mm) and the
  print's error; a 0.067 mm engagement on a lead-screw nut will skip. ISO 68-1's basic engagement is 5/8 H.
- Fix: warn below a share of the standard (say 50%) and fail below a print line or the printer's hole_comp; keep the finding in printedBoltModel; offer flanks 'standard' or a smaller thread_gap in the message.

### F4 (high, reproduced) A snap pin's bending strain is computed but never checked: a pin strained 20-40% (PLA yields near 2-3%) comes back with no warning and a "pass" on strength
- Where: packages/fixings/pins.mjs:213-219 (strain only goes into an `info` text), :266-269 (the only pass/fail is shear, bearing, pull).
- Repro (scratch/fixings/probe9.mjs):
  `pinModel('snap pin 4x6 barb 0.8', { slot: 3 })` -> strain 0.2 (20%), insertion 796 N, findings info, pass, info, info, info.
  `pinModel('snap pin 3x4 barb 1', { slot: 2, load: 5, pull: 2 })` -> strain 0.375, 747 N to push in, pin.strength **pass**.
- Reference: the cantilever snap formula used is right (Bayer/BASF: eps = 3 t y / 2 L²), and the same package already
  holds the annular snap to 0.7 x yield strain x 0.6 (fixings.snap_brief / snap_often, snaps.mjs:221-222). The snap pin skips that limit.
- Impact: a maker who shortens the slot or raises the barb (both documented options) gets a pin that snaps on first insertion, with an "all good".
- Fix: judge the pin's strain against the same permissible strain as annularSnapModel (fail over it, say the longest barb / shortest slot that passes); add the negative test.

### F5 (medium, reproduced + read) seating() bears the head on its outside diameter (and a hex head on its flats) instead of the bearing-face diameter dw: pressure under the head understated 1.3-2x
- Where: packages/fixings/strength.mjs:180 (`across = head.flats ?? head.diameter; ring(across)`).
- Repro: `seating('M3', { head: 'hex', material: 'pla', force: 500 })` -> area 14.14 mm², 35.4 MPa, **pass** (limit 39).
  ISO 4017 grade A gives dw,min 4.57 mm for M3: VDI 2230's A_p = pi/4 (dw² - dh²) = pi/4 (4.57² - 3.5²) = 6.78 mm², 73.7 MPa: a fail.
  For a cap head (ISO 4762 dw,min 5.07 for M3 against dk 5.5): 10.6 mm² vs 14.1, the pressure 34% higher than reported.
- Reference: VDI 2230 Part 1, surface pressure under the head, p = F / A_p with A_p from dw (the bearing face), not dk or s.
- Impact: a check that passes what VDI 2230 fails, mostly on hex heads; the limit itself (tensile strength as bearing) is an estimate the code names, but the area is a plain geometric error.
- Fix: add dw (bearing diameter, min) to the thread rule sets for each head and use it; until then, use the inscribed circle less the standard's chamfer, or 0.9 s.

### F6 (low, reproduced) Refusals for forces and torques say "in mm"
- Where: packages/fixings/model.mjs:80 (`positive()` always appends ", in mm"); 12 call sites pass N, N·m or MPa quantities (strength.mjs, pins.mjs, magnets.mjs, snaps.mjs, bolts.mjs).
- Repro: `preload('M3', { torque: -1 })` -> "preload: torque (in N·m) is a number above 0, in mm (got -1)". Also `shown(NaN)` prints "null": `preload('M3', { torque: NaN })` -> "(got null)".
- Fix: give positive() a unit argument; print NaN/Infinity as themselves in shown().

### F7 (medium, read) stripping() and screwLoad() take no account of the hole the thread is formed in
- Where: packages/fixings/strength.mjs:108-122: the options are depth and material only; the area is always the full basic 0.875 pi d Le.
- Evidence: `stripping('M3', { depth: 6, material: 'pla' })` gives 1114.1 N whether the thread is formed in the kit's 2.9 mm
  M3 pilot (x1c.pilot_m3, measured), a 2.5 mm tapped hole, or a printed internal thread whose drawn overlap is a quarter of
  the standard's (F3). Thread-forming screw makers (EJOT PT, the kit's own pt_k* sets cite them) give pull-out against pilot
  diameter, and the pilot is the one thing the kit measures per printer.
- Impact: the margins in screwLoad and lengthFor read the same for a loose and a tight pilot; the user is told to "halve it", but not by how much the hole changes it.
- Fix: take the hole (or its model) and scale the shear area by the engaged tooth depth, or at least warn when the pilot is over (d + d_minor)/2.

### F8 (medium, read + measured) The source is written in very long, dense lines: 313 lines over 200 characters, the longest 805
- Where: every module; e.g. bolts.mjs:74 (805 chars, one finding's text with five nested ternaries), model.mjs:56, magnets.mjs:216, strength.mjs:189.
- Measured: `awk` over the 11 modules: model 43 lines over 200 chars (max 786), threads 42 (646), strength 65 (446), seats 45 (563), snaps 33 (725), magnets 23 (779), pins 21 (516).
  The "3,100 lines" understate the code by about half; a reviewer's diff of one finding's wording touches a 500-character line of logic.
- Impact: a maintainability hazard for anyone but the author (or an agent) changing the sums; the bugs in F1-F4 sit in exactly such lines.
- Fix: a formatter with a print width (Prettier at 140 or so) once, and finding texts built by small named helpers apart from the arithmetic.

### F9 (low, reproduced) lengthFor silently drops a length given in the name
- Repro: `lengthFor(3, 'M3x20 cap', { into: 'insert' }).name` -> 'M3x6 cap', no finding about the 20 mm asked for.
- Fix: when the fixing has a length, check that one (fits / short / long) and say which sold length would fit, or refuse the name with a length.

### F10 (low, reproduced) lengthFor into a nut asks only the nut's height: the tip may end flush, its chamfered end in the nut
- Repro: `lengthFor(3, 'M3', { into: 'nut', washer: true })` -> M3x6 cap, engaged 2.5 mm where 2.4 is asked: 0.1 mm past the nut.
- Reference: usual practice (VDI 2230 / machine design texts, ISO 4753 thread ends) is at least one to two pitches past the nut, because the screw's end is chamfered.
- Fix: need = nut height + 2 P for a nut (a rule with its source in DEFAULTS).

### F11 (low, read) A threaded hole (hole kind 'thread') defaults to a printed mate, though it is offered for a bought screw
- Where: threads.mjs:351 passes `mate: o.mate` (undefined -> 'printed', threads.mjs:135); README "Holes by purpose" says the thread is modelled "so a printed part takes a screw with no tap".
- Effect: a bought M6 screw in `holeModel('M6', { kind: 'thread', depth: 10 })` gets half the printer's thread_gap (0.1 mm on the radius instead of 0.2).
- Fix: default mate to 'bought' for a hole, or make the user say it.

### F12 (low, reproduced) captiveNut's pause height is not held to a layer when the floor is off a layer, and its words disagree
- Repro: `captiveNutModel('M3', { at: [0, 0, 3.1] })` -> "pause the print at z = 5.7 mm, once layer 29 is down (0.2 mm layers)": layer 29 ends at 5.8 mm.
- Fix: round the floor (or the pause) to whole layers, or refuse a floor off a layer.

### F13 (low, reproduced) Small polish
- `thread M8 len 0.5` -> "a M8 thread 0.5 mm long..." (threads.mjs:181 uses "a" before a thread name; model.mjs has a() for this).
- 'M3.0' is not found as M3 (squash keeps "3.0"); 'M8 fine' cannot be said in a name though threadModel takes { pitch }.
- holeModel takes a printer hole_comp of 5 mm and draws an 8.4 mm M3 clearance hole without a word (no upper sanity bound on printer figures).

## Strengths (keep these)

- Rule data: well over 100 values checked against ISO 261/724, 273, 4762, 7380, 10642, 4017, 4032, 7089, 4026, 898-1, DIN 562/985, ASME B1.1/B18.3 and ASTM A574: all match, and edition differences (DIN 562:2013 M10 16 vs 17, DIN 985 vs ISO 10511) are stated in the rule text.
- Names: parseName reads 'M3x12 cap', '1/4-20 x 1 1/2 button', '#6-32', 'M3 nyloc nut', 'K30x10 pan torx', inches and fractions; refusals name the nearest (10-32 UNC -> "did you mean 10-32 UNF?", M3x12.5 -> "nearest are 12 mm and 16 mm").
- Every result carries `rests` (each figure with kind and source) and findings in the kit's one shape; estimates say they are estimates.
- Threads: ISO 68-1 and ISO 2904 profiles verified (d2 = d - 0.6495P, d1 = d - 1.0825P, ac by pitch, crest 0.366P); the printer refusal names the smallest thread that would print (M5 -> M6).
- Formulas verified correct: stress area (ISO 898-1), proof load (M3 8.8 2918 N = table), T = K d F, the 0.875 pi d Le basic shear area (Machinery's Handbook form, derived in the test), the elastic bolt-group method (torsion and plane-of-tension, checked by hand), the pivot sum for screws in a line, cantilever snap strain 3ty/2L² and Bayer's W = P(mu + tan a)/(1 - mu tan a), the Bayer annular factors X_N and X_W, the disc and block on-axis field formulas, and the press-fit pressure p = E i/d/(1 + nu).
- An independent cross-check passes: the package's own Hetenyi solution (tubeRing) gives a free-end tube 1.38x stiffer than Bayer's P = y d E X for three tubes, and 4.0x for a remote joint, which is the guide's "four times in theory" (scratch/fixings/probe10.mjs).
- README: 15 code examples, all run, all print what is written (scratch/fixings/readme/).
- Bad input is refused by name nearly everywhere: null, '', NaN, negative, wrong type, wrong unit words, typos in figure names ("did you mean clearance?").

## References used

ISO 68-1, ISO 261/724, ISO 273, ISO 2306 tap drills, ISO 4762, ISO 7380, ISO 10642, ISO 4017, ISO 4032, ISO 7089, ISO 4026, ISO 898-1, ISO 2904 (via DIN 103), DIN 562, DIN 985, ASME B1.1 and B18.3, ASTM A574; VDI 2230 Part 1 (bearing area under head from dw; preload scatter); Machinery's Handbook (thread stripping shear area); Bayer MaterialScience Snap-Fit Joints for Plastics (cantilever strain, annular P = y d Es X, X factors, mating force); Hetenyi, Beams on Elastic Foundation (free-end and long-tube ring loads); K&J Magnetics on-axis field formulas.

## Coverage

- Read fully: model.mjs, threads.mjs, strength.mjs, holes.mjs, seats.mjs, hardware.mjs, bolts.mjs, snaps.mjs, magnets.mjs, pins.mjs, fixings.mjs; rule sets m1_6..m12, the eight unified sets, pt_k30, t8-screw, t8-nut, engagement.
- Skimmed: draw.mjs (exports and helpers), README beyond line 130 (by section and via its examples), test.mjs beyond the strength/length tests (by test name), package.json.
- Not covered: the solids' geometry in depth (only volumes and polygon counts; no printcheck/manifold run on threads), magnets.json and pins.json rule values against sellers' tables, the remaining pt_k* sets, the coupon pages, fixingsFor inside the cad command, Windows behaviour, the published npm tarball.
- Experiments: 11 probe scripts and the 15 README examples, all in scratch/fixings/.

REPORT COMPLETE
