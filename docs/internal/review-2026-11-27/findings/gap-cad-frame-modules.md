# rulecad review: cad frame-assembly modules (unit key: gap-cad-frame-modules)

Status: COMPLETE (27 Nov 2026). All files in scope read in full; about 30 experiments run (below).
(F1-F12 there are not repeated), frames-structure.md and frames-motion.md (library side).

Checkout: a worktree of the repository at e71ed25. Scratch: scratch/gap-cad-frame-modules/.

## Findings

### G1 (high, correctness, reproduced): belt.tension splits the push F half and half between the two spans, though the same layout holds the carriage on two springs of different length; near the travel's ends one span takes up to 0.88 F, so the check passes a belt whose slack span goes under its least static tension

Where: packages/cad/lib/guides.mjs:441 (`slack = T - F / 2, tight = T + F / 2`); the layout it reads models the spans
as springs held at the pulley (packages/frames/belts.mjs:362-365, "the motor holds the pulley; the idler turns free",
a·b/(a+b) for the stretch, guides.mjs:453).

Reference: two springs of length a and b (stiffness k/a and k/b) anchored at a held pulley, a force F at the clamp
between them: the change of tension is F·b/(a+b) in span a and F·a/(a+b) in span b (series/parallel springs; the
same model the kit uses for belt.stretch). The textbook F/2 holds only where a = b.

Evidence: workspace scratch/gap-cad-frame-modules/ws (the frames guide's box, a rail g1 from 40 mm, 200 mm long on
x3.top, a belt g2 `{ "kind": "belt", "guide": "g1", "motor": { "model": "nema17" }, "accel": 3000 }`, 2 kg on the
carriage). `node ../beltsplit.mjs belt` (reads L.pathAt at the travel's samples): at the start of travel a = 70.0 mm,
b = 492.9 mm, so span a carries 25 + 6.18 x 0.876 = 30.41 N and the other way 19.59 N, against the kit's
`[pass] belt.tension ... the spans run from 21.91 to 28.09 N`. Seeded: the same at `"accel": 12000` (belt12k):
kit `[pass] ... slack 12.65 ... tight 37.35 ... within gt2-belt-6's 9.3 N least static`; by the split the slack span
falls to 3.37 N (under 9.3 N, so the belt can jump teeth) and the tight one reaches 46.6 N. Any F between 2(T - 9.3) x
0.57 = 18 N and 31.4 N passes wrongly with the default 25 N tension.

Impact: a fast printer-style axis (10-12 m/s² is ordinary under Klipper) passes belt.tension and skips teeth near its
ends; the motor sizing reads the same layout so the error is only in this check.
The test pins the same half split: packages/cad/test.mjs:4673 (`the spans: 25 N each less and more half the weight
and the push, 25 ∓ (W + push) / 2`), so it checks the code against itself.
Recommendation: take the worst of F·b/(a+b) and F·a/(a+b) over L.samples (the layout already walks them for the
stretch), report it with the carriage position, and add a test at a travel end. Effort: S.

### G2 (medium, correctness, reproduced): a slot nut half past a beam's free end passes every fasten and slot-nut check; only the overlap check catches it, and only where another part stands at that end

Where: packages/cad/lib/slotnuts.mjs:26-35 (nutGroupsOf keeps each nut as one point, `sc.slot.distance`; closures are
compared with EPS 1e-3, never with the nut's length); the fasten checks that place the nut (lib/fasten.mjs, fasten.slot
and fasten.end) read the screw's axis only.

Evidence: scratch/gap-cad-frame-modules/ws/projects/frame/assemblies/nutfree.json: one 300 mm 2020 beam x1 and a printed
gusset item `{ "kind": "gusset", "count": 1 }` at `x1.top@277`, fastened with `{ "screw": "M5 cap", "through": ["gp"],
"into": "x1.top", "at": ["gp.b1"] }`. `node ../probe.mjs nutfree . both`: `[pass] fasten.slot ... 299 mm from x1's end
a`, `[pass] fasten.end ... ends in a slide-in nut under the lips of x1's top slot: slot-nut-6-misumi-m5-slide-in`,
`[pass] fasten.engagement`, `[pass] frame.nut ... goes into x1's top slot from its end a`, `[pass] overlap: no parts
overlap`. The nut is 10 mm long (rules/slot-nut-6-misumi-m5-slide-in.json `length` 10, spec), so 4 to 5 mm of it, and
the gusset's arm, stand past the beam's end. In the frames-guide box (nutend6.json, the same plate at x3.top@277, x3
butting z2) it fails only as `overlap: z2.body and fasten-5-nut-1.body overlap by 123.292 mm³`, which does not say
the nut is off the end. A screw wholly past the end is refused as `x1.top is nowhere on the screw's axis (nothing of
it within 7 mm of it)`, loud but not naming the end (nutend5.json).

Impact: a plate or bracket at the free end of an arm or rail checks clean with its nut hanging out of the slot; the
maker finds it when the nut tips and the screw will not bite.
Recommendation: carry the nut's length (and the head's, for blind joins) into fasten.slot: fail where nut ± length/2
runs past 0 or the beam's length, saying "the nut runs n mm past x1's end b"; the same span lets slotnuts.mjs see two
nuts or a nut and a head that overlap. Effort: S.

### G3 (high, correctness, reproduced): a beam drawn printed is held to its short-term sag only; the kit's own creep figure, applied when a metal beam is merely tried printed, is never applied to a beam that is printed

Where: packages/cad/lib/framecheck.mjs (no mention of creep: `grep -n creep framecheck.mjs` is empty), so
frame.deflection solves a printed beam at its short-term modulus; packages/cad/lib/frameprint.mjs:111-124 (evaluate,
the what-if of `frame.printed`) solves again at PRINTED_DEFAULTS.creep_modulus = 0.5 of it (packages/frames/printing.mjs:44)
and fails on "its sag as it creeps"; couponChecks (frameprint.mjs:236-245) gives a printed beam beam.creep on stress only.

Evidence: scratch/.../assemblies/creep.json: a 150 mm `2020-printed` beam, `"printed": true`, fixed at x1.a, 4 kg at
x1.top@50%. `node ../probe.mjs creep '^beam\.(creep|printable)|frame.deflection'`: `[pass] frame.deflection: x1 at
x1.top@50% sags 0.273 mm ... against 0.417 mm` and `[pass] beam.creep: ... 4.14 MPa against the 5.85 MPa ... 1.41
times under it`; nothing else. The same file with `"frame": { "printed": "pla" }` (creepp.json) solves the same beam
at half the modulus and reports `it misses by 1.96 times on its sag as it creeps ... 1.37 mm at x1 along its length`.
Hand check of the short-term figure (the coupon, coupon.json, 240 mm simply supported, 1 kg): PL³/(48EI) = 9.80665 x
240³ / (48 x 2680 x 7604.94) = 0.1386 mm; kit 0.139 mm. Break mass (39 - 0.025) / (PL/4 x 10.6 / I per kg = 0.820)
= 47.53 kg; kit 47.53. Creep limit 0.15 x 39 = 5.85 MPa; kit 5.85. The formulas are right; the creep sag is simply not
applied where the beam really is printed.

Impact: AGENTS.md tells an agent to "report each printed beam's ... sag frame.deflection gives": for a shelf or arm
under a standing load that figure is half what the kit itself predicts after months.
Recommendation: in frameModelOf, give printed beams a second, long-term case at creep_modulus for the loads marked
sustained (or all masses), and hold frame.deflection to the worse; say "after creep (estimate)" in the text. Effort: S-M.

### G4 (medium, usability, reproduced): beam.printable says "frame.deflection says so" of a sag frame.deflection never reports, and tells a printed beam it "needs pla"

Where: packages/cad/lib/frameprint.mjs:225 (`(frame.deflection says so)`), :207 and :200 (`b.alloy ?? ...`, which is
the plastic for a beam that is printed already); the along-length sag it quotes comes from drawnSags (:94-103), which
frame.deflection does not run (framecheck.mjs:574-586, the gap cad-frames F8 describes).

Evidence: creepp.json above. In one report: `[pass] frame.deflection: x1 at x1.top@50% sags 0.273 mm ... against
0.417 mm`, and `[info] beam.printable: ... As drawn, unprinted, the frame already misses 0.684 mm at x1 along its
length (against 0.417 mm) (frame.deflection says so)`, and `x1 needs pla: printed in PLA, lying down ... it misses by
1.96 times`. The cantilever's tip does sag 0.684 mm (the beam.printable figure is the right one), but no fail says so.
Impact: a reader is told a failure exists in a finding that passed; the true failure (the tip) is only in an info.
Recommendation: until frame.deflection holds every beam along its length (cad-frames F8), word this as "the frame as
drawn sags ... (frame.deflection checks only the loads' points)"; for a printed beam say "stays printed" not "needs".
Effort: S.

### G5 (medium, usability, reproduced): the documented panel example, put on any closed bay of a frame, fails frame.nut on every clip and assembly.order with it, because a hand-written panel's clips default to slide-in nuts (the generator's panels use drop-in)

Where: packages/cad/lib/panels.mjs:90 and :123 (the clip's nut is `P.nut` or panelClipModel's default, a slide-in nut);
packages/frames/generate.mjs:265 gives generated panels `nut: 'drop-in'`; the README (packages/cad/README.md:1285) and
AGENTS.md:162 show the panel without "nut".

Evidence: door.json (the guide's box, the README's panel on the left bay y1, z3, y3, z1 with out [-1, 0, 0], and a
door on the front bay). `cad check frame/door --sweep --json` (39 s): 6 x `fail frame.nut: left: a clip into y1: 1
slide-in nut (slot-nut-6-misumi-m5-slide-in) goes into y1's back slot at 14.5 mm, between y1's end a (the blind join
...) and y1's end b ..., which close it at both ends ... give "nut": "roll-in"` and `fail assembly.order front-shut: no
build from bars to a square frame`. The fix is named well; the default is what is wrong: every bay of a box, table or
shelf is closed at both ends by joins, so the default fails wherever a panel is useful. (The door's hinges and catch on
z1 pass, as z1's ends are open under the foot and cap.)
Recommendation: default a panel clip's nut to the first through-the-opening kind the slot has (throughNut in
slotnuts.mjs already finds it), or to drop-in as the generator does; show "nut" in the README example. Effort: S.

Seeded checks that behaved well (reproduced; keep them): a door swung into a post in its way fails `sweep front-hinge, 0
to 120° in 24 steps: 50 to 55°: front.body hits post.body` (door2.json); an idler 3 mm off the pulley's line fails
`belt.line ... 0.599° off square, past the 0.25°` (beltx.json); a screw into `x3.top@400` on a 300 mm beam is refused
`"top.1@400" is past the end of profile-2020-misumi-hfs5 x 300` (nutend.json, though it names the profile, not x3, and
calls the user's only fasten "fasten 5", counting the generator's four foot fastens first); a 400 mm printed beam on
cad plates fails `plate.bed: x1 ... is 400 × 20 mm: bigger than the 256 mm bed` and cad check fails `beam.printable:
x1 ... 400 mm long, and x1c's bed is 256 mm: splice it in two` (bigplate.json); a slide-in nut shut between two joins
fails frame.nut naming both joins and the roll-in nut to use (nutend4.json).

### G6 (high, correctness, reproduced): join.drop calls a beam a cantilever when no other join holds it, even where frame.supports holds its far end; the prediction is 16 times the frame's own sag, and writing a real reading back either is refused for the wrong reason or stores a join spring 17 times too stiff, marked measured

Where: packages/cad/lib/joins.mjs:228-233 (dropChecks: "held by this join alone: in no other join", the only test;
frame.supports, fastens, fits and items on the beam are not looked at); packages/cad/lib/measured.mjs (writes
F L² / (d - beam) to joins.<kind>_bending). This adds to cad-frames F2 (which is the post's give left out); the
trigger here is different: the beam is not a cantilever at all.

Evidence: scratch/.../assemblies/propped.json: post z1 fixed at its foot, arm y1 joined blind at z1.top@390, 2 kg at
y1.top@150, and `"frame": { "supports": { "z1.a": "fixed", "y1.b": "pinned" } }` (the arm's far end on a support).
`node ../probe.mjs propped '^(join\.drop|frame\.deflection)'`: `[info] join.drop: ... y1 hangs from it alone, so 2 kg
at y1.top@150 ... drops it 0.337 mm ... Measure it with a dial indicator and write it back` and, in the same run,
`[pass] frame.deflection: y1 at y1.top@150 sags 0.0207 mm`. In a copy (ws2): `cad measured frame/propped
y1.drop=0.021` (the frame's own figure) is refused: `0.021 mm is no more than the 0.042 mm the beam bends by itself
... read the drop again`; `y1.drop=0.06` is taken: `joins.blind_bending: measured 25220000 N mm/rad, predicted 1500000
(estimate), ratio 16.8133`, written to rules/joins.json for every blind join in the workspace.
Impact: any arm or shelf beam joined at one end and resting on a support, a stop or another part at the other gets a
false "measure this" prompt; following it poisons the workspace's join figure.
Recommendation: emit join.drop only where the beam has no support, fasten, fit or item holding it besides the join
(or take the prediction from the frame solve with and without the join's spring, as cad-frames F2 suggests, which
handles both). Test: a propped arm gets no join.drop. Effort: S.

### G7 (medium, robustness, reproduced): a device mount at a percentage address (rail.front@50%) stops the whole build with `can't read "%"`, naming neither the item nor "mount.on"

Where: packages/cad/lib/services.mjs:62 accepts the address through beamAnchor (which takes `@50%`, as every beam
address may: beams.mjs:9-10), then :76 runs `num(dist)` on "50%" to find the plate's stretch of slot. The same
percentage branch exists in guides.mjs:212 and rodsGuide (:115), so only this caller misses it.

Evidence: scratch/.../assemblies/svc.json and svcp.json, a 400 mm 2020 rail with `{ "id": "psu", "bought":
"supply-24v", "variant": "LRS-50-24", "mount": { "on": "rail.front@200" } }` and a power wire `via` a run along
rail.front from 380 to 20. With @200: `service.mount ... the mount 27.66 g, 147.32× its load`, `wire.run ... 6 cable
clips ... across psu-mount (134.5 mm, a clip each side)` and a well-worded warn that the wire must go round the mount.
With `"on": "rail.front@50%"` (the same place): `THROWN: can't read "%"`, nothing else.
Recommendation: resolve the distance through the beam model (beamAnchor's origin z) rather than num(); test a
percentage and a negative mount address. Effort: S.

### G8 (high, correctness, reproduced): beam.printable holds a beam tried printed to Euler's load with both ends pinned, whatever holds it; a free-standing printed post passes at 94% of its real buckling load

Where: packages/cad/lib/frameprint.mjs:136-138 (`Pcr = π² E I / L²`, K = 1, and `buckling: Pcr / compression / margin`);
the drawn frame has a whole-frame linear buckling solve (frame.buckling "the whole frame, with the joins' springs"),
which evaluate() never runs on the frame with the printed section swapped in.

Reference: Euler's load of a column fixed at its foot and free at its top is π²EI/(2L)², a quarter of the pinned-pinned
figure (Roark's Formulas for Stress and Strain, 7th ed., table 15.1 case 1b; Timoshenko and Gere, Theory of Elastic
Stability, 2.1). A sway frame on blind joins sits between the two.

Evidence: scratch/.../assemblies/column.json: one 400 mm 2020 post fixed at its foot, 30 kg on its top, `"frame":
{ "supports": { "z1.a": "fixed" }, "printed": "pla" }`. `node ../probe.mjs column '^beam\.printable|frame\.buckling'`:
`[pass] beam.printable: z1 can be printed in PLA, lying down, spliced ... 2.13 on buckling (294.7 N against Euler's
1257 N, twice wanted)` and `[pass] ... every beam of the frame can be printed in PLA`. By hand 1257 / 4 = 314 N, so
294.7 N is 0.94 of the buckling load (margin 0.53 against the 2 asked). The aluminium post's own whole-frame solve in the
same run agrees with K = 2: `buckles first at 27.2 times its load` = 32026 / 4 / 295.2 = 27.1. (The aluminium
per-beam line, `against 32026 N it buckles at with both ends pinned`, is the same K = 1 figure, but there the whole-frame
check stands behind it; for the printed what-if nothing does.)
Impact: the printed-beam option is how a maker decides to swap metal posts for plastic ones; for posts, legs and
uprights of a free-standing frame it overstates the buckling margin up to four times.
Recommendation: run the whole-frame buckling solve on `swapped(fm.model, cands)` (the solver is already there) and take
its factor as the buckling margin; keep Euler only as the per-beam text. Effort: S.

### G9 (low, usability, reproduced): refusals inside an expanded frame count and name what the user did not write

Where: packages/cad/lib/framegen.mjs:95 (the generator's fastens go before the assembly's own), and the beam address
refusal (beamAnchor via beams.mjs:135-139) names the profile, not the item.
Evidence: nutend.json (the guide's box, which has no fasten of its own, plus one fasten into `x3.top@400`): `fasten 5:
"top.1@400" is past the end of profile-2020-misumi-hfs5 x 300`. The user wrote one fasten and `x3.top@400`; the message
says "fasten 5", "top.1" and the profile. The same pattern for joins: generated joins go first (framegen.mjs:94), so a
user's first join is "join 17" on a box.
Recommendation: number the user's entries by their place in the file (keep an index from before expansion) and name
the item (`x3.top@400 is past x3's end: x3 is 300 mm long`). Effort: S.

## Assessment

These fifteen modules (3,242 lines) are the glue that turns @rulecad/frames' parts into checked assemblies: joins
become taps, holes and fastens; panels, doors, mounts, wire runs, guides and belts become placed items with their own
screws; jigs, plates and the build page come out of the result. The glue is thorough and mostly right. Every closed-form
figure I recomputed agreed: the drill guide's stop (6FL/(Wt²) = 5.859 MPa, 4FL³/(EWt³) = 0.046 mm, both exact), the
beam coupon's sag and break mass (0.1386 mm and 47.53 kg by hand, 0.139 and 47.53 in the kit), the creep limit, the
printed bracket's FE stress against a hand root-section figure (9.05 against 8.53 MPa), and the drill guides' bush
positions against the sheets (all 16 equal). The seeded defects mostly fail loudly and by name: a door swung into a
post (with the angle), an idler off the pulley's line, a part bigger than the bed, a screw past a beam's end, a
slide-in nut shut between two joins (with the nut to buy instead).

What is wrong is at the model's edges, the same pattern cad-frames found: a check's physics is right for the case it
was written for and silently wrong next to it. belt.tension splits the push half and half though the same layout treats
the spans as unequal springs (G1); join.drop calls a propped arm a cantilever and its write-back stores a spring 17
times too stiff (G6, beside cad-frames F2); a printed beam's creep, computed for the what-if, is never applied to a beam
that is printed (G3); the what-if's buckling is pinned-pinned for a free-standing post (G8); a slot nut is a point, so
half of one past a free end passes (G2). Each is small to fix, and each is a test that compares against an outside
figure rather than the code's own (the belt test pins F/2). The documented panel example fails on any closed bay
(G5). The code is dense (346 of 3,242 lines over 200 characters, guides.mjs 93 of 454, the longest 754 characters) and
re-declares its vector helpers per file (cad-frames F10).

## Strengths worth keeping

- Refusals name the item, the option and the fix, and the checks say what each figure rests on (estimate, spec,
  measured, with dates): e.g. `frame.nut ... slot-nut-6-misumi-m5-roll-in ... give "nut": "roll-in"`.
- Every part a frame needs is placed by address, never typed: joins, fittings, panels, mounts, clips, guides, belts,
  each adding its own fastens so the fasten checks choose, count and check every screw (40 fastens checked on door.json).
- The door sweep finds a collision mid-swing with its angle (`50 to 55°: front.body hits post.body`), and the latch
  probe at 0.5° (PANEL_CHECK.latch_probe) shows care for the coarse-step miss.
- The jigs are derived from the assembly and agree with the sheets exactly (16 of 16 bushes at the sheet's distance),
  squaring corners are tried in both hands and placed whole on their beams, and their sizing is textbook cantilever
  sums that check by hand.
- Wire runs keep clips off a mount's plate and warn that the wire must go round it, in plain words (svc.json).
- Predictions to measure (join.drop, beam.coupon, frame.square) are wired to cad measured with a guard that refuses an
  impossible reading (a drop under the beam's own bending).

## References checked against

Roark's Formulas for Stress and Strain, 7th ed.: table 8.1 cases 1a and 1e (cantilever and simply supported beam,
PL³/3EI, PL³/48EI, M = PL/4) and table 15.1 cases 1a and 1b (Euler, pinned and fixed-free). Section modulus of a
rectangle bt²/6. Springs in parallel at a clamp between two spans of one belt (tension change F·b/(a+b)), the model
packages/frames/belts.mjs itself uses for the stretch. Rules read: slot-nut-6-misumi-m5-slide-in.json (length 10 mm,
MISUMI 2014 p. 2-559), PRINTED_DEFAULTS (packages/frames/printing.mjs:43-45).

## Coverage

Read fully: packages/cad/lib/fittings.mjs, joins.mjs, jigs.mjs, panels.mjs, beams.mjs, slotnuts.mjs, bought.mjs,
services.mjs, plates.mjs, framegen.mjs, frames.mjs, belts.mjs, frameprint.mjs, guides.mjs, framebuild.mjs lines 200-463.
Skimmed: packages/frames fitting.mjs (plateModel, addFindings), jig.mjs (the sizing formulas), belts.mjs:340-375,
printing.mjs defaults; the list of cad tests touching these modules (test.mjs:3243-4765) and the belt tests' formulas.
Not covered: the FE inside fittings (frames-structure F4 covers it), slotPlan's search on a frame with preloads (only
run indirectly through cad order on a 5-shelf frame: 34 s, 824 MB, no failure), the rods/screw guide and endstop paths,
the fittedStiffness choice of the same bending figure about both bending axes (read only, not tested), cad plates'
write path and plate re-use across edits, the jig 3MF output.
Experiments (about 30, workspace scratch/gap-cad-frame-modules/ws, assemblies in
projects/frame/assemblies/): belt, belt12k, beltx (G1, belt.line); nutend, nutend2-6, nutfree (G2, G9); bigplate
(plate.bed); door, door2 (G5, sweep); coupon, creep, creepp (G3, G4); column (G8); propped and ws2 cad measured (G6);
svc, svcp (G7); jigs on box (jigs.mjs, jigs2.mjs, jigs3.mjs); gusset.mjs and bracket.mjs (screw counts); shelf (cad
order timing); badjoin (G9). Scripts: probe.mjs (from cad-frames), beltsplit.mjs, plates.mjs.

REPORT COMPLETE
