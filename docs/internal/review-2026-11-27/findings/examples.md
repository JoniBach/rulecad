# Review unit: examples (bench, thin-picro, bicycle-frame, docs/guides)

Progress: finished 2026-11-27. Files finished: all of examples/bench READMEs, bicycle-frame, thin-picro README, docs/guides/*; see Coverage.

## Findings (added as found)

(Working notes; numbered findings are consolidated at the end. Each has evidence.)

### Early findings

E-a. Bench README is out of date with the workspace it heads (medium, read+counted). examples/bench/README.md:4 says "Every object here is in the `bench` project"; the workspace has 12 projects (arm, axes, bench, benchmarks, enclosures, fittings, flexures, gears, launcher, leg, mechanisms, showcase; `ls examples/bench/projects | wc -l` = 12, not the 14 in the brief). The README covers bench, gears, fittings and axes; arm, leg, launcher, flexures, mechanisms, benchmarks, showcase and enclosures are not mentioned (some have their own README/MEASURE/STREAMER files). package.json description still "Test blocks for rulecad's topology optimisation".

E-b. Example workspaces have no dependency on @rulecad/cad, so the README's `npx cad ...` works only inside the monorepo (medium, reproduced). examples/bench/package.json and examples/thin-picro/package.json have no "dependencies". In scratch/examples/bench (inside the repo) `npx --no-install cad help` works (resolves the root node_modules/.bin/cad). A copy at /tmp/rulecad-review/scratch/examples/benchcopy gives "npm error could not determine executable to run". Without --no-install npx offers to install the unrelated npm package `cad@0.0.0` (mappum, 2015, no bin). A maker who downloads one example folder cannot run its README's commands; and the name `cad` on npm belongs to someone else.

E-c. bicycle.mjs runs (exit 0, 10.0 s wall, 16 lines) and prints what the README says (11 tubes of 1242, 119 g, all 12.7 x 0.9, 1545 g, buckling 40%). But it hard-codes steel properties (bicycle.mjs:36-37,47: strength 275/2, density 7.85, E 210000) while also naming the rule set `s275` (line 43): the kit's "rules first, no raw numbers" playbook is broken in its own example, and the README's "Saved as problems/seat.json" (README:62) is not done by the script: nothing writes the joint problems, the user must.

E-d. Rule copies in the examples have drifted from packages/rules, by missing fields only (low, reproduced). A field-by-field diff (scratch/examples/ruldiff.mjs): bench/rules/pla.json lacks 18 kit fields (modulus/strength low-high bands, softening, cost); petg.json lacks 20; bench x1c.json lacks thread_gap, snap_clearance, pin_press, pin_slip, magnet_press, magnet_glue, magnet_crush, pilot_m3 (48 fields) and has two the kit no longer has (slide_gap, pin_gap, used only by launcher/inline.json); thin-picro x1c.json lacks 6 rules; thin-picro jlcpcb.json lacks npth_min and has 8 older `checked` dates (2026-10-14 vs 2026-11-07). No value differs where both have a field. `cad rules check` in the bench says so in plain words ("your copy is used as it is; the kit's pla now also has softening, cost ...", rules.new), which is good; but the showcase ships stale copies, and the README's "Record it as measured in rules/pla.json" makes the stale copy the one users edit. 10 of 16 copied sets are byte-identical to the kit's (dial-indicator, lm8uu, m2-m5, mill-3axis, mx, t8-nut; choc, do35, mx, oem, rp2040).

E-e. The frames guide (docs/guides/building-frames.md) is accurate to the figure (strength, reproduced). Walked sections 3-9 in scratch/examples/guide-frame with the repo's cad: draft profile, fill from the MISUMI figures, rules check passes; new/add load writes exactly the JSON the guide shows; `cad frame` prints the guide's expansion verbatim; `cad check frame/box` exit 0, 0 warnings, and every table figure matches (sag 0.0468 vs guide 0.047, 4.46 MPa, 277.6x buckling, rack 0.308 vs 0.996 mm, 13.9 Hz, diagonals 460.98 accept 0.95, 26 steps); printed brackets: racks 3.407 vs 0.95 mm as written; `--size`: 1.198 kg vs 2.017 kg drawn, margin 6.48x as written; rail on x3 with --sweep: exit 1 with 0.0494 vs 0.016 mm as written. Only drift: check took 30 s (guide: 15 s; machine loaded), and the "one diagonal brace" figure is now printed as stiffness (24 N/mm) not sway (guide: 0.825 mm). One contradiction: "Where this stops" says the checks take mass from the sheet wherever it gives it, but the beam lines say "201.28 g, from the drawn section's 182.49 mm² ... the sheet's 0.5 kg/m gives 204.25 g (-1.5%)" (cad list does use the sheet's 204.3 g).

Check results so far (scratch copy of examples/bench, `cad check <x> --json`, wall time on a loaded 8-core machine, max RSS from /usr/bin/time -l): see table at the end.
- bench/bracket-web: exit 0 but 82.5 s and 1,737 MB RSS for a check (a 56x56x112-cell FE report), over this review's 1.5 GB budget; 2 warnings: "24.4 mm² of layers lie out past what the layer below holds at 45°: needs supports" although the README says A, B and C "print standing on their back plate, as they're drawn", and "6.31% of the part is in members under 4 cells thick ... use a smaller cell (0.4 mm) and see that it settles" although the README says each specimen's stiffness "has settled to within 5%". Predicted 95.3 / 24.3 N/mm against README 95.2 / 24.4 (fine).
- axes/x-belt: exit 0, 0 warnings, every figure in README's table reproduced (37.4 N, 22.29x, 810.3 mm/808 mm, 24.16-25.84 N, 3.4 mm, 0.55 mm/21.45 mm, 53.8 °C). Text oddity: "motor.holds g1-1 holds with the power on, Infinity times over".

E-f. The machines guide (docs/guides/machines.md) reproduces too (strength, reproduced). In the bench copy, `cad list arm/arm` (42 s) gives exactly the guide's screw table (4 M2x10, 1 M3x3 set, 4 M3x6, 3 M3x8, 4 M3x8 countersunk, 6 M3x10, 8 M3x12, 1 M3x16, 2 M3x30, 2 M3 nuts; 30.4 g of fixings). `cad machine leg/stand` (47 s), `cad plot leg/stand` (13 s) and `node projects/leg/send.mjs ... --dry-run` work (146 blocks, peak 5333 steps/s under 8000). "A machine on a frame": the four commands write the assembly shown; `cad check frame/slide` exit 1 with every figure the guide gives (reach 32.1 mm to spare, sag 0.0127 mm, rack 0.308 vs 0.5 mm, lowest mode 24.1 Hz, task.accuracy fail 1.456 mm with straightness 1.083 mm biggest). Small: plot of the shipped leg/stand warns "a cycle takes 2.89 s on the motors, against the gait's 2 s: the motors are too slow for it", so the showcase gait is not one its motors can run.

E-g. The pilot/insert/nut guide's figures all match packages/rules/m3.json (pilot 2.9, depth 5, insert 4/6.7/1.6, nut 5.5/2.4) and x1c.pilot_m3 2.9 measured (MEASURE.md row 5) (strength, read). But see E-h: the bench workspace that hosts the fixings coupon it sends you to has an x1c copy without pilot_m3.

E-h. Measurements made on the bench are stranded in an example's rule copy and never reached the kit (medium, read+git). examples/bench/rules/x1c.json has the only two `kind: measured` values in the bench: slide_gap 0.4 mm and pin_gap 0.05 mm ("Fit test plate (launcher/fittest, PR #99)", checked 2026-11-02). `git log -S'"pin_gap"' -- packages/rules/x1c.json` finds nothing: they were never in the kit. The kit's x1c instead carries pin_press 0.05, pin_slip 0.2, slip 0.1 and print_gap 0.3, all `estimate`. Conversely the kit's one measured value (pilot_m3 2.9) is missing from the bench's own x1c copy. So the kit has 3 measured figures in all, in two different files, and a design in the bench and one in a new workspace use different fits.

E-i. The measured ledger is empty (medium, counted; extends docs-readiness's count). examples/bench/results.json: 9 specimens' predictions filled, `measured` all `[[],[],[]]`, material block blank. bench/projects/flexures/results.json: predictions for each flexure, every `readings: []`. benchmarks/MEASURE.md: 47 numbered rows, 2 with a result (row 3 D-bore, row 5 M3 pilot). Every stiffness in the bench README is a prediction; the README says so ("Predicted stiffness") but the top-level README of the bench calls them "printed and load-tested", which is not yet true (README.md:3, package.json description).

E-j. Raw-number lint: the designs keep the rule, their helper modules don't, and the lint cannot see helpers (medium, reproduced). Ran @rulecad/variables `lint()` (the same function cad check uses, packages/cad/bin/cad.mjs:599) over every example file (scratch/examples/lintall.mjs): 131 design `.js` files under objects/, 129 clean (strong), 2 with raw numbers: launcher/objects/inline.js (4: `Array.from({ length: 9 })`, 13, 12, 8 at lines 59, 64) and launcher/objects/magazine.js (2: `* 100` for percentages in error messages, lines 17, 19: the lint has no exemption for unit conversions). 16 helper `.mjs` files: 15 have raw numbers, 294 in all: launcher/objects/inline-slide.mjs 49, inline-spring.mjs 48, inline-hinge.mjs 25 (generated outline coordinates such as `-121.164, -8.319`), inline-layout.mjs 7, gears/make-sampler.mjs 9, sampler-layout.mjs 1, benchmarks/make-card.mjs 5, bicycle.mjs 53. cad.mjs:599 lints only `d.js`, so inline.js imports 129 hard-coded numbers through `./inline-*.mjs` that no check sees. The kit's own rule can be stepped round with one import.

E-k. The showcase project's "quick to optimise" is not true cold (medium, reproduced). projects/showcase/project.json: "Parts chosen to show ... small, quick to optimise". `cad check showcase/twist` cold (no cached result: `.cache/` is gitignored, the bench ships none) was still "optimising twist (no result yet ...)" at 504.7 s and 1.38 GB RSS when killed (machine load ~10, so perhaps 2-3x slower than idle). A maker opening the showcase first meets a multi-minute silent optimisation behind a `check`.

E-l. A registered launcher object fails `cad check` on main (high, reproduced). `cad check launcher/magazine` (bench copy): exit 1, "✗ numbers in magazine.js that should be variables: line 17: 100, line 19: 100" (the `* 100` that turns a strain into a percent inside an error message, examples/bench/projects/launcher/objects/magazine.js:17,19). magazine is in launcher/project.json's objects and in the launcher assembly that the launcher README says to check. Either the example regressed when the lint got stricter, or nothing runs the examples' checks in CI; both mean the showcase can go red unnoticed. Also a lint weakness: a unit conversion inside a template string is not a measurement.

E-m. The gear sampler warns against the kit's own design rule (low, reproduced). `cad check gears/sampler`: exit 0, 1 warning "the first layer's outline is 9.6 times a plain shape's of the same area, on a part 180 mm across: edges are where a first layer lifts and curls. Make the footprint smaller and solid". README:146 presents the frame proudly as "a ladder of bars, not a plate". The showcase demonstrates the thing the check warns against.

E-n. The in-line launcher, the project's current direction, ships springs past their own strain limit and is not a registered object (medium, read). launcher/objects/inline-hinge.mjs:2 and inline-slide.mjs:2 (generated by shape-*.mjs): "its peak strain 1.13% is over 1.00%"; inline-slide's shaping took "1046 s, 19998 tries". The shaped outlines are frozen into the source as coordinates (49 and 25 raw numbers) because shaping is far too slow to run inside a design: a library weak spot (flexures' shaping has no cache the design can call). Good: inline.js:37 refuses a shape made for another layout or material ("a spring was shaped for another layout or material: run node ... shape-inline.mjs"). launcher/project.json lists 7 objects; inline, flat and fittest (the README's main subjects) are not among them, so `cad status` does not show them. The launcher README records the cartridges pistol as "a total failure" in print (README:13), and its "Still to do" is open: as a showcase it documents a design in flux.

E-o. `cad status` hides unregistered objects (low, reproduced). flexures has 11 object designs but project.json lists 2 (sampler, spring); `cad status` shows 2. Same for launcher (10 vs 7), showcase (4 vs 3: guitar missing), arm (19 vs 17). A newcomer browsing `cad status` misses most of the flexure bench (block, joints, kirigami, lattice, sampler2-4, tray, tube).

E-p. "Rules first" is mostly prose: 77% of the examples' design variables are bare numbers (low, counted). scratch/examples/varstats.mjs over every objects/*.json with a .js beside it (131 designs, 1,968 variables): 1,513 (77%) have a plain number as value, 344 (17%) are expressions naming a rule set (`x1c.line * 2`), 111 other expressions or choices. Every literal has a `rule` sentence (0 without), which is good, but none carries a `kind` or `source`, so the trace for most figures ends in a sentence. By project: bench 24% literal (the best: its specimens derive from rules/bench.json), benchmarks 87%, arm 82%, mechanisms 80%. Example arm/objects/base.json: 17 of 21 variables literal ("side", "corner", "column"...). The lint.numbers pass ("every measurement is a variable") is met by moving a number from .js to .json with a sentence; it says nothing about rules. For an AI agent copying these examples, the lesson learnt is "put numbers in JSON", not "derive from rule sets".

Formula spot-check, flexures bench README predictions (bench/projects/flexures/README.md, sampler.json height 8 mm, PLA E 2680 MPa): leaf 40 mm x 0.84 mm, k = 3EI/L³ = 3·2680·(8·0.84³/12)/40³ = 0.0497 N/mm (README 0.050); travel to 2% = 2εL²/(3t) = 25.4 mm (README 25); 1.26 mm: 16.9 mm (17); parallel guide 30 mm, k = 24EI/L³ = 3.18 N/mm (3.18). All agree (Roark, cantilever with end load; guided beam pair).

E-q. thin-picro: the finished board cannot be reproduced from the repository without a 40-minute, layout-sensitive autoroute and KiCad (medium, read). examples/thin-picro/.gitignore excludes `.cache/` (the route cache), `exports/` and `.versions/`; no Gerber, drill, KiCad or route file for 0.7.2 is tracked (`git ls-files examples/thin-picro` has the sources, 10 rule sets and 7 3D models only). README:87 "routes in about 40 minutes", README:105 "a shift of a tenth of a millimetre can take a layout from passing to dozens of clearance errors", and `cad export` "needs KiCad installed" (README:110). Good: the router and every tscircuit library are pinned to exact versions in packages/pcb/package.json (`@tscircuit/capacity-autorouter` 0.0.982, `tscircuit` 0.0.3031), so a replay should be deterministic, but nothing records a hash of the routed board to confirm it. Not run here (40 min over the 3-minute budget).

E-r. thin-picro names the wrong release in two places (low, read). README:110 says `cad export` makes `module@0.7.1.kicad_pcb`; module.json:5 is 0.7.2, and README:99 says 0.7.2 is the one finished for the fab. rules/thin_picro_pins.json, which the macropads place the module from, has source "thin-picro/module@0.7.1" and scripts/module-pins.mjs:5 shows the 0.7.1 command. Someone ordering boards could upload the 0.7.1 files the review flagged.

E-s. Library weak spots that the examples carry in plain sight (collected; each a finding about a library, low-medium, read):
1. lamina (flexures) is one layer: mechanisms/README.md:15-20 "`latch`: a push-push latch, not working yet ... Lamina needs parts at different heights ... before this one can work".
2. flexures shaping is too slow to run in a design: launcher inline-slide.mjs "1046 s, 19998 tries", frozen into source (E-n).
3. Pawl seat on the gear tensioner "set by eye (the check allows it into the teeth, where it would bend)" (bench README:203-205): no contact/flexure check between gears and a ratchet pawl.
4. The pcb autorouter is fragile: thin-picro README:105-108 (0.1 mm shifts flip pass/fail; layout found by trial), :35-39 three GPIO "for drawing by hand in KiCad", :44 the VBUS bridge "laid once the rest is routed" to keep the router stable, :113 KiCad needed for Gerbers because "the other Gerber writer" cannot draw the pads.
5. Booleans tilt faces: showcase/objects/guitar.json:28 gables drawn "steeper than 45°, so a boolean's tilt can't flatten them past the limit" (and bench README:124-126: smoothed results' faces "tipped back" to 45°).
6. 3D FE in a check is heavy: bench/bracket-web 82.5 s, 1.74 GB (E-early), leg/stand check above 1.7 GB RSS.
7. The leg stand's gait is slower than its motors can step (E-f).

E-t. Showcase READMEs claim clean results the checks no longer give (medium, reproduced).
- mechanisms/key: README "Every flexure stays within its strain limit ... and is stopped by the frame before it breaks". `cad check mechanisms/key`: exit 0 in 20.7 s with 2 warnings: "stem has an arm narrower than 3 mm tied on at one end only, near (27.1, 11.0): it bends under load" and "stem: pushed 1.0 N across the plane ... it moves 0.56 mm out of the plane ... more than the print gap. Trap it across the plane".
- bench/bracket-web: README says it prints standing on its back plate and its stiffness is settled; the check warns of 24.4 mm² needing supports and of thin members whose stiffness "is rough" (earlier note).
- launcher/magazine fails (E-l). gears/sampler warns of its own ladder footprint (E-m).
The documents were true when written; nothing keeps them true (no example run in CI, see E-u).

E-u. No test or workflow checks every example; only hand-picked ones (medium, read). packages/cad/test.mjs uses examples/bench in about 12 tests (benchmarks motors, fittings/kit-2020, axes/x-belt line-for-line, beam-test, lever milled, arm assembly, machine files) and .github/workflows/test.yml:76-85 runs the firmware simulator on bench exports. Nothing runs `cad check` across all 131 example designs, so launcher/magazine has failed since the lint change of #113 (confirmed: the lint from 4f2e0a3^ finds 0 numbers in magazine.js, today's finds 2) (2026-11-07, lint now reads code inside template `${}`; magazine.js last changed 2026-10-31) without anyone noticing. A cheap sweep (each object with a cached or skipped optimisation, as here: 40 checks in under 12 minutes) would catch this.

Timeouts (skipped at 175 s, over the brief's 3-minute limit): showcase/twist (cold optimisation, killed at 504.7 s by a runner bug, 1.38 GB), showcase/bin (cold optimisation), launcher/inline (lamina with three shaped springs), leg/stand (assembly with a gait; >1.7 GB RSS before the kill, while `cad machine leg/stand` took 47 s). Not attempted because they need cold optimisations: bench/lever, lever:both, lever:milled, bracket, bracket:printable, bracket:side, lever-bench, bracket-bench, showcase/tree, showcase/guitar; thin-picro/module (40-minute route).

E-v. Bench README figures that no command reproduces, and two that drifted (low, reproduced).
- gears/tensioner: `cad check gears/tensioner` exit 0, 0 warnings, 15.9 s; it reports ratios and "89.4 g printed in 6 parts; heaviest out 42.1 g, frame 24.1 g, mid 13.1 g". README:196 says "86 g of PLA: frame 22, spool shaft 41, middle shaft 13 ...". The README's strength table (13.9 MPa by Lewis, 17.8 MPa by FE, pawl 5.1 N click, 0.7% strain, 97 N buckling) is not printed by the check, and no script in the project computes it: a reader cannot re-derive it.
- thin-picro macropad:front: check gives "65.2 × 106.5 mm"; README:200 says 67.6 × 105.7 mm.
- bench/lever after a cold `cad optimise bench/lever` (40.2 s, 165 MB): check 4.4 s, "100 N/mm" down, "185 N/mm" angled, volume +0.52%: exactly README:24 and results.json. bench/lever-bench then checks in 1.7 s, 0 warnings. Good.

E-w. thin-picro's macropad is a genuinely reproducible board (strength, reproduced). `cad check thin-picro/macropad:front` in a scratch copy: exit 0 in 25.4 s, 740 MB, every connection routed (68 tracks, 9 vias), finish rules met, JLCPCB limits, and "KiCad 10.0.8's design-rule check, its own planes poured: no errors (warnings: 3 silk over copper)". The module's pins come from a committed rule set, so this needs no 40-minute route. (thin-picro/macropad-rear assembly: over 175 s, skipped. Small: the pcb findings carry no `code`, against the project's findings-as-data convention: 15 of 15 here have code None but `schema`.)

E-x. bicycle-frame as a showcase (low, reproduced). The run's answer is that every tube is the lightest size and the layout has a brace from the rear axle to the handlebars (`rear-bars`, 242 g, the heaviest) and two members crossing others without meeting (README:46-50): honest, but it shows the layout optimiser producing something that is not a bicycle, and the punch line (README:57-59) is that a flat layout cannot size a real frame. A reader learns the tool's limits more than its strengths.

## Check results (cad check --json, scratch copies; exit, seconds, max RSS, counts pass/info/warn/fail)

| Target | Exit | s | RSS | Findings |
|---|---|---|---|---|
| bench/lever-bar | 0 | 3.5 | - | all pass, 28.2 N/mm as README |
| bench/lever-plate | 0 | 9.9 | 253MB | p15 i7 w0 f0 |
| bench/rig | 0 | 14.2 | 192MB | p19 i2 w0 f0 |
| bench/hanger | 0 | 3.1 | 127MB | p12 i1 w0 f0 |
| bench/gauge-arm | 0 | 4.2 | 175MB | p14 i3 w0 f0 |
| bench/bracket-web | 0 | 82.5 | 1737MB | p14 i7 w2 f0 |
| axes/x-belt | 0 | 11.5 | 409MB | p83 i30 w0 f0 |
| fittings/kit-2020 | 0 | 14.8 | 461MB | p98 i80 w0 f0 |
| enclosures/snap-pot | 0 | 6.9 | 232MB | p23 i5 w0 f0 |
| enclosures/snap-pot-closed | 0 | 19.8 | 406MB | p4 i0 w0 f0 |
| gears/sampler-gear | 0 | 3.8 | 170MB | p11 i0 w0 f0 |
| gears/tensioner-pawl | 0 | 2.6 | 113MB | p11 i0 w0 f0 |
| gears/tensioner-frame | 0 | 4.0 | 226MB | p11 i0 w0 f0 |
| arm/base | 0 | 9.1 | 307MB | p12 i3 w0 f0 |
| arm/sun | 0 | 5.3 | 256MB | p11 i0 w1 f0 |
| arm/gripper | 0 | 8.2 | 285MB | p12 i1 w0 f0 |
| arm/jaws-check | 0 | 12.8 | 409MB | p19 i7 w1 f0 |
| benchmarks/fixings-coupon | 0 | 67.6 | 1000MB | p19 i67 w2 f0 |
| benchmarks/slot-coupon | 0 | 15.4 | 293MB | p151 i0 w0 f0 |
| benchmarks/dial | 0 | 4.5 | 173MB | p12 i1 w0 f0 |
| benchmarks/slot-test | 0 | 1.5 | 164MB | p2 i0 w1 f0 |
| benchmarks/fixings-test | 0 | 14.6 | 1127MB | p2 i0 w1 f0 |
| leg/foot | 0 | 3.1 | 154MB | p12 i1 w0 f0 |
| leg/tie | 0 | 3.6 | 116MB | p11 i0 w0 f0 |
| launcher/disc | 0 | 3.5 | 112MB | p11 i0 w0 f0 |
| launcher/pin | 0 | 5.8 | 119MB | p11 i0 w0 f0 |
| showcase/twist | SIGKILL | 504.7 | ? | p0 i0 w0 f0 |
| flexures/spring | 0 | 1.6 | 114MB | p11 i0 w0 f0 |
| launcher/magazine | 1 | 1.9 | 126MB | p10 i0 w0 f1 |
| gears/sampler | 0 | 8.2 | 344MB | p11 i0 w1 f0 |
| benchmarks/card-gear | 0 | 2.9 | 173MB | p11 i0 w0 f0 |
| benchmarks/stand | 0 | 6.9 | 200MB | p11 i0 w0 f0 |
| benchmarks/servo-test | 0 | 5.2 | 257MB | p11 i4 w1 f0 |
| arm/forearm | 0 | 4.4 | 237MB | p18 i2 w0 f0 |
| arm/arm-z | 0 | 9.0 | 459MB | p21 i12 w5 f0 |
| leg/thigh | 0 | 8.0 | 336MB | p12 i2 w0 f0 |
| leg/stand | SIGKILL | 175.1 | ? | p0 i0 w0 f0 |
| enclosures/snap-pot-slotted-closed | 0 | 22.2 | 435MB | p4 i0 w0 f0 |
| showcase/bin | SIGKILL | 175.2 | ? | p0 i0 w0 f0 |
| flexures/block | 0 | 3.4 | 109MB | p3 i0 w0 f0 |
| launcher/frame | 0 | 12.8 | 245MB | p11 i0 w0 f0 |
| launcher/inline | SIGKILL | 175.0 | ? | p0 i0 w0 f0 |
| mechanisms/key | 0 | 20.7 | 324MB | p27 i3 w2 f0 |
| thin-picro/keycap | 0 | 3.2 | 133MB | p13 i0 w1 f0 |
| thin-picro/mx-switch | 0 | 1.9 | 111MB | p3 i0 w0 f0 |
| thin-picro/macropad:front | 0 | 25.4 | 740MB | p13 i2 w0 f0 |
| thin-picro/macropad-rear | SIGKILL | 175.2 | ? | p0 i0 w0 f0 |
| bench/lever | 0 | 4.4 | 252MB | p14 i5 w0 f0 |
| bench/lever-bench | 0 | 1.7 | 264MB | p21 i1 w0 f0 |
| gears/tensioner | 0 | 15.9 | 697MB | p13 i5 w0 f0 |


## Assessment

The examples build on main far better than their size would predict: of 50 cheap targets across all 12 bench projects and thin-picro, 44 check with exit 0 (33 with nothing to warn of), 1 fails (launcher/magazine, a lint regression from #113), and 5 ran past 175 s (cold optimisations, the in-line launcher, a gait assembly, a macropad assembly). The three guides are the best thing in scope: building-frames.md and machines.md reproduce to the printed figure, command by command, and the pilot guide's figures match the rule sets. bicycle.mjs runs in 10 s and prints what its README says. The x-belt axis and the lever bench reproduce their README tables exactly.

What holds them back: nothing keeps the examples true (no sweep in CI, so one is red and three READMEs claim clean results the checks no longer give); the bench README describes 4 of 12 projects and calls them "printed and load-tested" when the ledger is empty (2 of 47 MEASURE rows, 0 bench readings, 3 measured rule values in the whole kit, two of them stranded in an example copy); a downloaded example cannot run its own `npx cad`; the playbook is followed in the letter (129 of 131 designs lint clean) but 77% of variables are bare numbers with prose, and 294 raw numbers sit in helper modules the lint never reads; thin-picro's finished board needs a 40-minute fragile route and KiCad to reproduce, and names the wrong release in two places. The examples also expose library limits honestly (one-layer lamina, slow shaping, a fragile autorouter, heavy 3D checks), which is useful to the owner.

## Scores

- builds_today 3: 44 of 50 sampled targets check with exit 0, 1 fails, 5 time out; guides reproduce.
- showcase_value 3: bench lever/bracket, x-belt, fittings kit and macropad are strong; launcher, latch and bicycle show limits; README covers 4 of 12 projects.
- follows_own_playbook 3: 129/131 designs lint clean; 77% literal variables; 294 raw numbers in unlinted helpers; stale rule copies.
- reproducibility 3: frames and machines guides exact; ledger empty; thin-picro module not reproducible cheaply; npx outside repo fails.
- guides 4: accurate to the figure; small drift (mass source, brace figure, timing).

## Coverage

- Read fully: examples/bench/README.md, examples/bicycle-frame/README.md and bicycle.mjs, examples/thin-picro/README.md, docs/guides/building-frames.md, machines.md, pilot-insert-nut.md, mechanisms/README.md, flexures/README.md (first 40 lines fully, predictions table), results.json files.
- Skimmed: launcher/README.md (headings, first 30 and last 5 lines), MEASURE.md (rows by script), shape-*.mjs and inline-*.mjs headers, arm/objects/base.*, showcase/problems/twist.json, thin-picro scripts/module-pins.mjs, cad.mjs:592-615 (lint call), variables.mjs lint().
- Not covered: arm/leg STREAMER.md, launcher README middle sections, most individual design .js files beyond lint/statistics, `npm create rulecad --machine arm` from npm (used the bench copy instead), thin-picro module route/export (40 min), cad export of any example, cad preview/animate output images, the 175 s timeouts listed above.
- Experiments: about 45 commands (50 checks via scratch/examples/run-checks.mjs, guide walks in scratch/examples/guide-frame, lint and variable statistics scripts, rule diffs, npx outside the repo, cold optimise).
- References: Roark's Formulas (cantilever 3EI/L³, guided pair 24EI/L³, travel 2εL²/3t; beam P L³/48EI and /192EI as the frames guide uses).

REPORT COMPLETE
