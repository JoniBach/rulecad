# rulecad review: cad, frames in assemblies (unit key: cad-frames)

Status: COMPLETE (27 Nov 2026). A second reviewer picked this up at 18:15 after the first was cut off; F1 and F4 were re-run and hold exactly as written. Source files read in full: all 18 in scope (framecheck, framebuild, framegen,
frameheat, frameprint, frames, framesize, fittings, guides, jigs, joins, beams, belts, bought, panels, plates, services,
slotnuts). Tests read so far: frame checks test at packages/cad/test.mjs:4796. Experiments are being added below as run.

Reviewer scope: packages/cad/lib/{framecheck,framebuild,framegen,frameheat,frameprint,frames,framesize,fittings,guides,
jigs,joins,beams,belts,bought,panels,plates,services,slotnuts}.mjs (4,650 lines), their tests in packages/cad/test.mjs,
docs/guides/building-frames.md and docs/fixings-and-frames.md. Checkout: a worktree of the repository at e71ed25.

Scratch workspace used for every repro: scratch/cad-frames/ws (a folder with
package.json and projects/frame/project.json `{"name":"frame","material":"PLA","objects":[]}`); assemblies are in
ws/projects/frame/assemblies/<name>.json. `node ../probe.mjs <name> '<code regex>' [text|json|both]` builds the
assembly and prints checkAssembly's findings; `node ../react.mjs <name>` prints the support reactions of the kit's own
frame model (frameModelOf + @rulecad/fea/frame).

## Formulas checked against an independent reference (all reproduced by running the kit)

| What | Reference | Hand figure | Kit's figure | Verdict |
|---|---|---|---|---|
| Sag of a simply supported 2020 beam, 600 mm, 5 kg at mid-span (assembly `ss`) | Roark's Formulas for Stress and Strain, table 8.1 case 1e: PL^3/(48EI); P = 49.033 N, E = 69972 MPa, I = 7420 mm^4 | 0.42498 mm | 0.425 mm (`alone`) | right |
| The same with the beam's own weight | 5wL^4/(384EI), w = 0.5 kg/m | 0.42498 + 0.01594 = 0.4409 mm | 0.441 mm | right |
| Peak bending stress, same beam | M/W, M = PL/4 + wL^2/8 = 7575.6 N mm, W = I/c = 742 mm^3 | 10.21 MPa | 10.203 MPa | right (0.07% low) |
| Lowest mode, same beam with the 5 kg at mid-span | Blevins, Formulas for Natural Frequency and Mode Shape: f = (1/2pi) sqrt(48EI / ((M + 0.4857 m) L^3)) | 23.83 Hz | 23.831 Hz (the first mode that is not the free spin) | right |
| Section orientation: 2040 lying flat (roll 0) and on edge (roll 90), same load (`ss2040`, `ss2040r`) | PL^3/(48EI) with I = 13580 and 51300 mm^4 | 0.2322 and 0.0615 mm | 0.232 and 0.0615 mm | right: Iy/Iz and `up` are mapped the right way round |
| Euler load of a 400 mm 2020 post | pi^2 EI/L^2 (Roark table 15.1 case 1a) | 32,026 N | 32026.388 N | right |
| join.drop of a 300 mm 2020 cantilever, 2 kg, blind join 1.5e6 N mm/rad (`cant`) | FL^3/(3EI) + FL^2/k | 0.340 + 1.177 = 1.517 mm | 1.517 mm | formula right; see finding F2 on what it leaves out |
| Tip sag of the same cantilever on its 390 mm post fixed at the foot, joins rigid | beam FL^3/3EI = 0.340 plus post turning M h/(EI) x 310 = 6080 x 390 / (69972 x 7420) x 310 = 1.416 | 1.756 mm | 1.756 mm (`aloneRigid`) | right |
| Panel as a shear web (webOf, framecheck.mjs:120) | shear panel: F/delta = G t a / h; equivalent diagonal k = G t d^2/(a h); clips by strain energy | derived by hand, same expressions | n/a | algebra right |

## Findings (added as they are confirmed; most severe first within what is found so far)

### F1 (high, correctness, reproduced): no check finds a frame that tips over; feet are modelled as holding the frame down, and frame.rack passes a frame that the same push would topple

Where: packages/cad/lib/framecheck.mjs:429 (supportMap: every support holds x, y, z both ways), :719-774 (rackCheck),
:557 (the text "pinned, as feet stand on a floor").

Evidence 1 (`tall`): `{"frame":{"kind":"box","inside":[160,160,900],"profile":"2020-misumi-hfs5","join":"blind"},"items":[]}`
is a 200 x 200 x 940 mm box weighing 2.52 kg. `node ../probe.mjs tall '^frame\.'` gives
`[pass] frame.rack: racked along x: 20 N pushed at the top (frame.push, an estimate) sways it 1.862 mm ... It stands within the limit as it is`.
`node ../react.mjs tall` solves the kit's own model under weight plus that 20 N: the floor must pull two feet DOWN with
45.46 N each (`z1.a vertical -45.46`, `z3.a vertical -45.46`). By hand the box tips at W x half-width / H =
24.7 N x 90 / 930 = 2.4 N, an eighth of the push the check says it stands.

Evidence 2 (`tipfeet`): the shelf frame of the kit's own test (4 legs, 620 x 320 mm footprint, printed feet fitted) with a
600 mm arm joined outside the footprint and 10 kg at its end. Overturning 10 kg x 610 mm against about 2 kg x 310 mm
restoring. Reactions from the kit's model: `z1.a ... -43.57`, `z3.a ... -45.91` N (the floor pulling down). No finding of
any code mentions tipping, uplift or a reaction; frame.solve says `held at z1.a (pinned, f1, a foot)`.
`grep -n -i "overturn\|topple\|uplift\|reactions" packages/cad/lib/*.mjs` finds nothing.

Impact: a maker's free-standing frame with an overhung load, or a tall narrow one, checks clean and falls over.
Recommendation: after each statics case read `reactions`; where a support that is a foot or a guessed lowest end is in
tension along "down", fail `frame.tip` with the overturning and restoring moments. In frame.rack, report the push that
tips the frame (weight x lever / height) beside the sway. Say in frame.solve that supports hold both ways unless
"frame.supports" names them. Effort: S to M.

### F2 (high, correctness, reproduced): join.drop predicts the drop of a cantilever as if the beam it hangs from were rigid, tells the user to measure and write it back, and `cad measured` then stores a join spring that is wrong by the other beam's give, marked "measured"

Where: packages/cad/lib/joins.mjs:221-253 (dropChecks), text at :247; packages/cad/lib/measured.mjs:206-210.

Evidence (`cant`): a 400 mm 2020 post fixed at its foot (`"frame":{"supports":{"z1.a":"fixed"}}`), a 300 mm 2020 arm
joined blind at 390 mm, 2 kg at the arm's end. `node ../probe.mjs cant '^(join\.drop|frame\.deflection)'`:
`join.drop: ... 2 kg at y1.b, 300 mm out from z1's face, drops it 1.517 mm ... Measure it with a dial indicator and write it back`
and, two lines on, `frame.deflection: y1 at y1.b sags 3.042 mm ... (of these, 2.933 and 1.756 mm from the 2 kg there alone)`.
The second is right (hand: beam 0.340 + post turning 1.416 + join 1.177-1.216); the first leaves out the post.
In a copy of the workspace (ws2) I wrote the kit's own figure back: `cad measured frame/cant y1.drop=2.933` printed
`joins.blind_bending: measured 680800 N mm/rad, predicted 1500000 (estimate), ratio 0.4539`, wrote rules/joins.json with
`kind: measured`, and the next check said `bending measured on the joint rig on 2026-11-27` and a sag of 4.349 mm: the
post's give is now counted twice, and every blind join in the workspace is 2.2 times too soft and no longer flagged as
an estimate. AGENTS.md tells an agent that any join.drop is "a prediction ... to measure and write back".

Impact: the kit's honesty mechanism (estimate until measured) is turned into a wrong "measured" figure for every frame in
the workspace, in any real frame with a cantilever arm.
Recommendation: take the prediction from the frame solve (the sag at the load with and without the join's spring, so the
other beams' give is in "beam" and only the join's turning is solved for), or emit join.drop only where beam b is held
fixed along its length (the rig), and say so in the text. Effort: S to M.

### F3 (medium, correctness, reproduced): frame.heat does not hold a printed beam to its plastic's softening point, and grows it by aluminium's expansion

Where: packages/cad/lib/frameheat.mjs:61 (alpha falls back to FRAME_HEAT.expansion for any beam), :72-79 (only
`o.fitting` items are held to softening).

Evidence (`heat`): a frame with one printed PLA beam (`"beam":{"profile":"2020-printed","printed":true,"material":"pla"}`,
240 mm), one printed PLA bracket join, and `"frame":{"heat":{"air":70}}`. Output: the bracket fails
(`works at 70 °C (the air), 13 °C over its 57 °C softening point`); the PLA beam has no frame.heat finding at all; and the
info line gives `{"id":"p1","grows":0.2808}` = 23.4e-6 x 240 x 50, aluminium's figure (PLA is about 68e-6 /K, so about
0.8 mm), under the sentence "A frame of one alloy grows alike every way, so it stays square". No rule set in
packages/rules has an `expansion` rule (`grep -l '"expansion"' packages/rules/*.json` is empty), so the "alloy's own
expansion" branch never runs for any beam; `abs.json` has no `softening` rule, so an ABS fitting is never held either.

Impact: printed beams are a headline feature; one in a warm enclosure passes frame.heat in silence.
Recommendation: hold `o.beam.printed` beams (and printed objects) to softening as fittings are; give the plastics and
alloys an `expansion` rule; where beams of two materials are in one frame, say the difference in growth. Effort: S.

### F4 (low, robustness, reproduced): frame.limit is the one numeric frame option not held to sense, and an expression that fails in a frame option aborts the whole check without naming the option

Where: packages/cad/lib/framecheck.mjs:564 (limitFor: `s.num(s.a.frame.limit)` unchecked; compare :181 for rack and
frameheat.mjs:26).

Evidence: shelf frame with `"frame":{"limit":-1}`: `cad check` prints `✓ files match their schemas` and then
`✗ x1 at x1.top@50% sags 0.321 mm ... against -1 mm, the assembly's frame.limit: -0.32 times over`; `"limit":0` gives
`Infinity times over`; `"limit":[1]` is taken as 1. `"limit":"abc"`: the whole of `cad check frame/badlim` is two lines,
`Shelf (fit: ...)` and `"abc": no item or rule set "abc" (items: ...)`, exit 1, with no finding and no mention of
frame.limit (the throw comes out of limitFor inside report(), which nothing catches). `frame.rack.load: "x"` and
`frame.heat.air: "hot"` are caught but also lose the option's name. `frame.printed: "unobtainium"` is an info
(`which beams can be printed is not found`), where every other misnamed option is a fail.
Recommendation: validate `limit` beside `rack` in frameModelOf (above 0); wrap `s.num` for frame options so the message
starts with the option's name. Effort: S.


### F5 (high, correctness, reproduced): frame sizing keeps the drawn profile's join springs for every profile it tries, so it picks a profile that then fails cad check, and rejects one that passes

Where: packages/cad/lib/framesize.mjs:205 (`sizing([withStrength(fm.model), withStrength(fm.rigid)], ...)`: only sections,
alloys and mass change per choice); the springs come from framecheck.mjs:434 (`x.k.bending`, the drawn join's), while
@rulecad/frames joinStiffness (packages/frames/join.mjs:140) scales a join by (width/20)^3 (JOIN_SCALE.size).

Evidence A (picks a failing profile). Workspace ws4. `c40sz`: the `cant` cantilever drawn in 4040-misumi-hfs8 (post
400 mm fixed at its foot, 300 mm arm joined blind, 0.5 kg at its end), `"size": {"profiles": ["2020-misumi-hfs5",
"2040-misumi-hfs5", "4040-misumi-hfs8"], "groups": {"all": ["z1","y1"]}}`.
`cad frame frame/c40sz --size` prints `all | 2020-misumi-hfs5 (drawn 4040-misumi-hfs8) | 0.35 | the lightest in the
list | 1.48x`. `--size --write` writes 2020 into both beams. The next check: `[fail] frame.deflection: y1 at y1.b sags
0.894 mm ... against 0.833 mm`. The sizing solved the 2020 arm on the 4040 join's 12 N m/mrad spring; the 2020 join is
1.5 N m/mrad, eight times softer.

Evidence B (rejects a passing profile). `csz`: the same frame drawn in 2020 with 2 kg, profiles [2020, 4040]:
`no profile in the list meets every limit; nearest: ... 2020-misumi-hfs5 ... 0.27x`. Drawn in 4040 by hand (`c40`), the
same load passes: `frame.deflection: y1 at y1.b sags 0.312 mm ... against 0.833 mm`. The 4040 trial was solved on the
2020 join's spring (drop at the join alone 19.6 N x 300^2 / 1.5e6 = 1.18 mm, over the limit whatever the beam).

Impact: on any frame whose sag rests on its joins (most open frames, every cantilever), the sizing's choice is wrong in
one direction or the other; AGENTS.md tells an agent never to pick a profile by hand where the sizing can.
Recommendation: give each choice its joins' springs (joinStiffness for the trial profile pair, or a bought set's own
figure) as part of the trial design: let `fits`-style per-design hooks also rebuild element `ends`. Add a test that
sizes, writes, re-checks and expects the same margin. Effort: M.

### F6 (high, correctness, reproduced): the build page never squares a corner-post box in plan: its two bay finders disagree, and the build's misses the top and bottom rings

Where: packages/cad/lib/framebuild.mjs:79-109 (`baysOf`: a bay needs two cross beams each joined directly to both of
the other pair) against packages/cad/lib/framecheck.mjs:76-107 (its own `baysOf`, which also finds bays whose rails meet
through a post, `via`). Two functions of the same name and purpose in the same package, with different rules and
different tolerances (parallel within 1e-6 against 1e-3).

Evidence: `tall` (the kit's own box generator, 200 x 200 x 940, blind joins). A script (scratch/cad-frames/bays.mjs)
prints both: framecheck finds six bays, `z1-x1-z2-x3 | z1-y1-z3-y3 | z2-y2-z4-y4 | z3-x2-z4-x4 | x1-y1-x2-y2 |
x3-y3-x4-y4`; framebuild finds the four upright sides only. `cad order frame/tall` squares side 1, side 2, then at step
18 "the diagonals of each bay the sides did not": z1-z3-y1-y3 and z2-z4-y2-y4. The top and bottom rings are never
measured. Squaring the four upright faces does not fix the angle between them (each is a rectangle hinged on its
post), so a box built to these steps can be a parallelogram in plan by any amount while the page is headed "from bars to
a square frame". The same bays drive `frame.square` in cad check and `cad measured ... frame.square.<beams>`.

Impact: the default generated frame (box, also table, shelf and gantry rings where rails join posts) can be built out of
square in plan by a maker following the page exactly; rails, guides and panels on the top then do not fit.
Recommendation: one bay finder, in @rulecad/frames or one cad module, used by the check, the build and the racking; give
a ring whose rails meet through posts its diagonals at the step after its last join. Test: a generated box's build lists
six diagonals. Effort: S to M.

### F7 (high, correctness, reproduced): the frames guide's own sizing step, written in with --size --write, leaves a box that fails seven checks

Where: packages/cad/lib/framesize.mjs:264-353 (writeSizing: changes `beam.profile` and `fitting.profile`, never the
expanded `fasten` screws), :69-101 (joinFit: holds a blind join to slot and head sizes, not to the key's way in);
docs/guides/building-frames.md:267-276.

Evidence: a fresh workspace (scratch/cad-frames/g1), the guide's section 4 commands as written with the kit's
2020-misumi-hfs5 (which the guide offers), then section 6's
`npx cad set frame/box "frame.size.profiles=[1515-openbeam, 2020-misumi-hfs5, 3030-misumi-hfs6]"` and
`npx cad frame frame/box --size`. Output matches the guide (1515-openbeam everywhere, x group 6.48x). Then
`cad frame frame/box --size --write` and `cad check frame/box --json`: fail fasten.clearance x4 (`foot-z1's hole
measures 3.5 mm where an M5 screw passes through`: the foot was redrawn for 1515's M3 bore but the written fasten still
says `"screw": "M5 cap"`), fail overlap x1 (feet and those M5 screws), fail fasten.access x1 and fail assembly.order x1
(`the screw of "blind join of x1.a to z1.back@26" can't be reached in any order: z1 stands over it`), and warn beam.mass
x12 (the kit's own 1515-openbeam section weighs 15.3% off its sheet). The sag at the load is 0.147 mm against the
0.833/6.48 = 0.129 mm the sizing promised (F5: the 1515 joins are softer than the 2020 springs it solved with).

Impact: the guide's documented path ends at a design `cad kit` refuses, and the sizing's choice is not a buildable one;
an agent told to size rather than choose by hand lands here.
Recommendation: rewrite the expanded fasten screws from the new profile's end bore (or regenerate the generated frame
with the new profile instead of expanding the old one); make joinFit also run the access check, or re-check the written
design in memory and refuse to write one that fails. Test the guide's example end to end. Effort: M.

### F8 (medium, correctness, reproduced): a beam's own sag is checked only where a load or a named point is; and the sag picture's "at most" figure reads the nodes only, 130 times under the real sag

Where: packages/cad/lib/framecheck.mjs:574-586 (frame.deflection runs only over fm.loads, fm.points, fm.guides);
:915 and :923 (frameShape picks the worst case and writes its label from `r.deflection.most`, which is the largest node
movement, not the movement along elements that the same function draws at :920).

Evidence: `huge`: `cad new frame/huge --assembly --frame box --profile 2020-misumi-hfs5 --inside 3000,3000,3000 --join
blind`. `cad check` (21 s) gives frame.solve, frame.rack (warn, 59 mm sway) and frame.stress / frame.buckling passes, and
no frame.deflection finding at all. A script calling frameShape (scratch/cad-frames/most.mjs) gives `largest movement
under own weight (mm): 0.039`, which is what `<assembly>.frame-sag.svg` is labelled with. The same frame with
`"points": ["x3.top@50%"]` (`hugep`): `frame.deflection: x3 at x3.top@50% sags 5.192 mm, with the joins' springs; 4.396
mm with the joins rigid ... against 8.333 mm`. Hand check, Roark table 8.1 case 2e (uniform load, ends pinned and fixed):
w = 0.0048 N/mm, 5wL^4/(384EI) = 9.75 mm pinned, 1.95 mm fixed: 5.2 mm on springs lies between, so the solver is right
and the summary is not.

Impact: an unloaded long rail (a gantry rail before its carriage is drawn, a shelf's empty beam) is never held to
span/360, and the picture the guide sends the user to says the frame barely moves.
Recommendation: hold every still beam's worst sag along its length to its span limit (sagAlong already exists); take
`most` from the element stations, as the drawing does. Effort: S.

### F9 (medium, usability, reproduced): one check report gives the same beam's sag under a guide as 0.003 mm (guide.budget) and 0.0494 mm (frame.deflection, a fail)

Where: packages/cad/lib/guides.mjs:382-383 (guide.budget prints the library's own-weight-and-carriage estimate,
GUIDE_DEFAULTS.sag in packages/frames/guide.mjs:41); the frame's solved figure replaces it only inside a task's error
budget (packages/cad/lib/task.mjs:149-152, via s.frameGuideSag).

Evidence: the frames guide's section 8 as written on its section 4 box (scratch/cad-frames/g3):
`cad add guide frame/box --kind rail rail=rail-mgn12 carriage=MGN12H on=x3.top from=25 length=250 nut=drop-in`, then
`cad check frame/box --sweep`. It prints `g1: along its travel it adds rail parallelism 0.016 mm (spec), carriage play
0.01 mm (spec), beam straightness 1.083 mm (spec), beam sag 0.003 mm (estimate) to the error budget` and, in the same
run, `[fail] frame.deflection: x3 under guide g1, between 25 and 275 mm sags 0.0494 mm ... against 0.016 mm ... 3.09
times over` (the guide's claim of 0.0494 mm reproduces exactly).
Impact: a reader (or agent) quoting the error budget for a guide on a loaded beam takes a sag 16 times too small; the
same assembly with a task would say 0.0494.
Recommendation: where the frame is solved, let guide.budget take s.frameGuideSag as task.mjs does (frame checks run
first or the budget line is written after them), or drop the sag term from guide.budget and point to frame.deflection.
Effort: S.

### F10 (medium, maintainability, read): the frame modules are dense to the point of being hard to review: one 3,954-character line, two bay finders, the same helper written twice in one file

Where: packages/cad/lib/framecheck.mjs:557 (frame.solve's text: a single template literal of 3,954 characters with
about 25 nested conditionals); framecheck.mjs has 96 lines over 200 characters, guides.mjs 93, framebuild.mjs 46,
fittings.mjs 41 (`awk` count over the 18 files in scope); frameModelOf is one function of 340 lines
(framecheck.mjs:167-509) returning an object of 40 fields; framesize.mjs defines the same section-axes function twice
(`faceAxes` :55 and `axes` :269); the vector helpers dot/cross/sub/add/n3/r3 are redefined in 12 of the 18 files
(27 definitions); two `baysOf` with different rules (F6); `const a = () => 'an'` (framesize.mjs:102) stands in for an
article. framesContext is exported from both frames.mjs:18 and beams.mjs:33 with different signatures.
Impact: the bugs in F5 and F6 are of the kind this hides: two copies of one idea drifting apart. A second
contributor (or the owner in six months) cannot change frame.solve's wording safely.
Recommendation: build findings' text from small named clause functions (one per clause, each tested by its output); one
vec3 module for cad/lib; one bay finder; split frameModelOf into beams, loads, supports, joins and poses steps with
their own return types. Effort: M.

### F11 (medium, api, read): the structural model of a frame lives in the command, so a JavaScript developer using @rulecad/frames cannot check a frame at all

Where: frameModelOf, the bays, the rack and frequency checks (packages/cad/lib/framecheck.mjs), frame.heat
(frameheat.mjs), the sizing glue and the write-back (framesize.mjs), the build order and slot-nut trapping
(framebuild.mjs, slotnuts.mjs). @rulecad/frames has the parts (profiles, joins and their springs, squareness, cut
lists, jigs) and @rulecad/fea has the solver; nothing in @rulecad/frames turns beams and joins into a solvable model:
`grep -ln "@rulecad/fea" packages/frames/*.mjs` lists join.mjs, fitting.mjs and profile.mjs (fittings by FE), no frame.
Of the 18 files in scope, 15 import @rulecad/frames and wrap it (a sound split for placement and files); the five
named above (about 2,000 lines) are engineering that belongs with the library.
Impact: the kit's most valuable engineering (a frame solved on estimated join springs, racked, sized and built) is
reachable only through cad's assembly format and file system; a web IDE would have to bundle the command's lib.
Recommendation: move a pure `frameModel({ beams, joins, supports, loads })` with deflection, rack and frequency checks
into @rulecad/frames (findings as data, no fs), keep cad's job as reading the assembly into that input. Do it before the
front-end work. Effort: L.

### F12 (low, robustness, reproduced): the generators accept sizes no frame can be built to, leaving it to cad check

Evidence: `cad new frame/tiny --assembly --frame box --profile 2020-misumi-hfs5 --inside 5,5,5 --join blind` is made
(outside 45 x 45 x 45); `cad check frame/tiny` then fails the overlap of every post with its join screws and every blind
join's thread engagement (`engages 5 mm ... where engagement.aluminium asks 2 diameters, 10 mm`). `--inside 30000,...`
is accepted too. `--inside abc` is refused as `frame.inside: needs at least 2 entries`, which does not say it wants
numbers. Zero, negative, two-entry and unknown join kinds are refused well, by name.
Recommendation: refuse in the generator an inside smaller than the join's own need (a's end bore depth, the head's
room), naming it. Effort: S.

## Assessment (second reviewer's summary)

The frame unit is ambitious and mostly right where it computes. The beam model was checked by the first reviewer
against Roark and Blevins in eight cases and agrees to the third figure; the frequency test in packages/cad/test.mjs
compares to a hand formula within 1%; the squareness stack (each cut a·δ/d, each join's play h·slip/d, first-order
geometry of a trapezoid) is right; the build page's diagonals (sqrt(160² + 900²) = 914.11) and cut bars (6 x 160 + 6 x
3 kerf + 10 trim = 988, offcut 12) check by hand. The guide's figures reproduce exactly where I ran them (13.9 Hz, 26
steps, 1515-openbeam at 6.48x, 3.407 mm rack, 0.0494 mm under the rail). Messages are plain and almost always say
what to do. Every figure carries what it rests on, and estimates say so.

What holds it back is not the arithmetic but the joins between its parts: a sizing that solves trial profiles on the
drawn profile's join springs (F5) and writes designs that fail the next check (F7); two bay finders that disagree, so
the build never squares a box's rings (F6); supports that hold the frame down, so nothing catches a frame that tips
(F1); a "measured" join spring that is wrong by the post's give (F2). Each is a model boundary, and each is the kind of
error the dense, duplicated code (F10) hides. The engineering belongs in @rulecad/frames (F11) before a web IDE is
built on it.

## Strengths worth keeping

- Every finding says what it rests on (estimate, measured, spec) and gives the joins-rigid bound beside the
  springs figure: frame.deflection, frame.rack, frame.frequency (framecheck.mjs:570, :767, :811).
- The solver agrees with closed forms: PL³/48EI, 5wL⁴/384EI, Euler, Blevins' mass-on-beam mode, all to 0.1% (first
  reviewer's table); the test file pins the gantry mode against a hand formula within 1% (test.mjs:5245).
- Racking advice is solved, not guessed: each gusset, brace and panel is put in the model and its gain reported, the
  cheapest that meets the limit advised (framecheck.mjs:743-773).
- Refusals are by name with the fix: frame.supports, frame.size, generator sizes, join kinds, past-the-end addresses
  (all reproduced above).
- The build page is complete and checkable: cut bars with kerf and trim, drill and tap per mark, sides built flat,
  nuts loaded before the join that traps them, torque per join, diagonals with a derived tolerance.
- Tests of the frame checks use hand figures and include failing cases (sag over a limit, stress at 300 kg, a
  portal tipping in buckling, frequency pass/warn/fail on three ramps).

## Tests: what they do not cover

- No test sizes a frame drawn heavier than the list's lightest and re-checks the written choice (F5's unsafe
  direction); the sizing test (test.mjs:5448) only goes from 2020 up, where the drawn springs are conservative.
- No test of a frame that tips, or of support reactions (F1).
- The build test (test.mjs:3658) does not count a box's diagonals, so the missing rings (F6) pass.
- No test of an unloaded long beam's sag (F8), nor of guide.budget against frame.deflection (F9).
- Several bounds are wide: `lighter > 2.222 && lighter > 1.51 && lighter < 6.04 * 1.1` (sizing test), `compression >
  24.5 && < 30` (shelf buckling).

## References used

Roark's Formulas for Stress and Strain 7th ed. tables 8.1 (cases 1e, 2e) and 15.1 (case 1a); Blevins, Formulas for
Natural Frequency and Mode Shape (mass on a beam, Rayleigh); first-order geometry of a trapezoid for diagonal
differences; statics of a rigid box on a floor (tipping push = W b / 2H); ISO 7380 button heads via the kit's own sets.

## Coverage

Read fully (first reviewer): all 18 source files in scope. Read fully (second reviewer): framecheck.mjs, framesize.mjs,
framebuild.mjs lines 1-200, the frame check, sizing, heat and frequency tests, docs/guides/building-frames.md sections
4-9, docs/fixings-and-frames.md section 4.8. Skimmed: guides.mjs (budget), frameheat.mjs (expansion), frames
package join.mjs (joinStiffness), fea sizing input. Not covered in depth: belts.mjs, services.mjs, panels.mjs door
logic, plates.mjs packing, frameprint.mjs's creep and coupon formulas, jigs' FE margins, slotnuts' closure logic beyond
the build run. Experiments: about 30 commands (assemblies in scratch/cad-frames/ws, ws4, g1, g2, g3).

REPORT COMPLETE
