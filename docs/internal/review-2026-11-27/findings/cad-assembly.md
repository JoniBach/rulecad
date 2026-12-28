# rulecad review: cad assemblies, joints, fastening, motors, machines, optimisation problems (unit cad-assembly)

Reviewer's status: finished 27 Nov 2026. Every source file in scope read in full (list under Coverage); about 30 scripts
and commands run, some 260 cases. Commit e71ed25, a worktree of the repository. Nothing tracked was changed.

Scope: packages/cad/lib/{assembly,fasten,fixings,motors,motorsvg,drive,gait,grip,machine,power,wires,pins,magnets,seats,
loads,optimise}.mjs, packages/cad/schemas/{assembly,problem}.schema.json, and their tests in packages/cad/test.mjs.
The joint mathematics these files call lives in packages/model-link/model-link.mjs:283-397; I read and tested that too.

Words used: a *finding* is one line of `cad check` (pass, warn, fail, info, with a code such as `fasten.length`);
a *fasten* is the assembly's relation for a screwed joint; *FE* is finite elements; *reproduced* means I ran it and saw it,
*read* means the code shows it. Scratch files are in scratch/cad-assembly/ (workspaces
`ws`, `wsclip`, a copy of examples/bench in `bench`; scripts `*.mjs` and `x/*.mjs`).

## Assessment

This unit is the part of the kit that turns drawn parts into a checked machine, and most of what it computes is right.
I checked the joint transforms of all six joint types against rotation matrices written out by hand, the motor sums
(direct drive, lead screw, belt, the README's stepper figures) against hand calculation, the fasten relation's length,
engagement, seat pressure and load sharing against hand sums, the step counts in the machine description, and the flat
FE against beam theory: all agree, most to three figures. The messages are the best thing here: a wrong name is refused
with the names that exist, a failing screw is told which length would do. Of roughly 125 wrong or boundary inputs I
tried, about three in four were refused or failed in plain words.

What holds it back is at the seams between checks. Seven findings are a check passing what it should fail, or a wrong
number given without warning: a fasten across an air gap (F1); motor.torque leaving out the weight of the arm it turns,
beside a motor.accel that says it stalls (F4); motor.accel wrong by hundreds to thousands of times for any slide, in the
kit's own example (F5); the flat analysis reading a clamped edge as one point, ten times too soft (F6); FE results for clips and
links cached by a key that does not hold the part, so a neck made four times thinner keeps its pass (F7); a press fit
that passes any overlap (F8); and peak stress read at cell centres, so the safety factor is 15 to 22% high on the default
cells (F19). Each is a small change; none needs a redesign. The schemas have drifted from the code and README (F2, F3).

The structure is the long-term risk. fastenOf is one function of 463 lines with lines up to 712 characters; checks pass
state to each other by writing on the built assembly (F11); working figures are bare literals outside fasten.mjs (F18).
The tests are careful where they exist, with hand sums in comments, but they did not reach any of the seven cases above,
and the one 7,386-line test file takes about two hours in CI.

Before advertising: fix the seven high findings and the schema drift (a week). Before building a front end on this:
split fasten.mjs and assembly.mjs along their own section comments and take the hidden state out of the checks.

## Scores (1 poor, 2 weak, 3 acceptable for a 0.x library, 4 good, 5 excellent)

| Dimension | Score | Why |
|---|---|---|
| correctness | 3 | Core sums and transforms verified right by hand; seven checks pass what they should fail or give a wrong figure |
| api_design | 3 | Formats and findings-as-data are consistent and well thought out; schema drift, a unit mix in values, hidden state between checks |
| robustness | 3 | Named mistakes are refused in plain words; structural mistakes surface as TypeErrors and several numbers are unchecked |
| tests | 3 | Hand-derived figures and failing cases where tests exist; none at the seven high findings; one two-hour file |
| docs | 4 | Every README claim I ran held except two keys the schema refuses; dense, and the library entry points have no types |
| maintainability | 2 | A 463-line function, 700-character lines, helpers written out 8 to 12 times, order-dependent checks |

## Strengths worth protecting

1. Joint mathematics is right. Fixed, revolute, prismatic, cylindrical, ball and path joints, follow with ratio and offset,
   and frame inversion all match rotation matrices written by hand (x/joints.mjs: e.g. a point (0,3,0) on a lid hinged about
   +x at (10,0,5) goes to (10,0,8) at 90°); rings of joints and followers that follow each other are refused by name.
2. Motor sums are right. 0.15 kg at 100 mm: 0.1471 N m needed (hand 0.1471). Lead screw of 8 mm lead, 8 mm across,
   friction 0.2: 188.4 N available (hand: 0.417 x 2π x 0.575 / 0.008 = 188.4), not self-locking at 17.7° against 11.3°;
   2 mm lead locks. Belt 20 teeth: 62.3 N (hand 62.3). The README's "0.269 N m on 12 V against 0.283 on 24 V" for a
   17HS4401 at 300 rpm reproduces to four figures.
3. The fasten relation reads holes from the meshes and its arithmetic checks out: M3x10 chosen for 5 mm of plate and 5 mm of
   pilot; M3x20 for 17.5 mm with washer and a 2.4 mm nut; seat 14.2 mm² x 39 MPa = 553 N = 0.33 N m at K 0.2; at 0.3 N m,
   500 N and 35.3 MPa. Each message gives the measured figure, the rule it rests on and the cure ("M3x20 cap would do").
4. fasten.load shares load between screws as the hand sums say (pure shear 9.83 N each; pure pull 9.83 N each; thread
   margin (928.4 - 550) / 17.9 = 21.2) and errs on the safe side, naming the estimates it rests on.
5. Refusals by name. `joint hinge: base has no anchor "nope" (anchors: top, hinge)`, `fasten 1: "screw" names a screw ...:
   M3 hex nut is a nut`, `load 1: j is a revolute, so give its torque (N m)`: this is consistent across the unit.
6. The optimisation's cache is keyed by the whole problem and the solver's source; a second run takes 0.9 s and says
   "(cached)". The flat FE agrees with Euler-Bernoulli within 2% at ten cells (3.67 mm against 3.73).
7. The machine description's steps are right (200 x 16 / 360 = 8.889 steps a degree; 4096 / 8 = 512 steps a mm for the
   28BYJ-48 on an 8 mm lead) and each figure says where it came from (`_why`).
8. Tests that state their hand derivation with each figure's source (test.mjs:596-606) are a model for the rest of the kit.

## Findings, most severe first

| # | Severity | Finding |
|---|---|---|
| F1 | high | A fasten passes when the parts it screws together are not touching |
| F4 | high | motor.torque and motor.holds leave out the weight of the parts the motor moves |
| F5 | high | motor.accel is wrong for a slide (inertia, gravity and unit) |
| F6 | high | The flat analysis reads a box support as a point and crashes on a polygon |
| F7 | high | Clip and link FE cached by a key that does not hold the part |
| F8 | high | A negative fit `min` passes any overlap |
| F19 | high | Peak stress read at cell centres: safety factor 15 to 22% high on 4 to 5 cells |
| F2 | medium | The assembly schema refuses keys the code reads and the README documents |
| F3 | medium | The validator ignores `oneOf` and `minimum` |
| F9 | medium | A gap fit out of range is only a warning |
| F10 | medium | A fasten never looks at the wall round the far hole |
| F11 | medium | `cad machine` does not carry the acceleration `cad check` planned; hidden state |
| F12 | medium | motor.torque's values mix N m and N for a slide |
| F13 | medium | Duplicate ids accepted |
| F14 | medium | Malformed files surface as TypeErrors |
| F17 | medium | File and function size, duplication |
| F20 | medium | Test gaps; one two-hour test file |
| F15 | low | Unchecked numeric inputs |
| F16 | low | Misleading messages for a wrong problem |
| F18 | low | Working figures as bare literals |

The details follow in the order they were found.

### F1 (high, correctness, reproduced): a fasten passes every check when the parts it screws together are not touching
- Where: packages/cad/lib/fasten.mjs:766 (`grip = zGrip - zHead`: the stack is whatever lies between the seat and the far
  hole's mouth, air included); nothing in fastenOf compares one member's far face with the next member's near face.
- Repro: scratch/cad-assembly/f1.mjs. Bracket (5 mm plate, two M3 clearance holes) over base (two 9 mm M3 pilots),
  `"fasten": [{ "screw": "M3 cap", "through": ["bracket"], "into": "base", "at": ["bracket.h1", "bracket.h2"] }]`,
  bracket placed at `[0, 0, "base.tall + 20"]` (20 mm of air between the parts), no gap fit written.
- Result: exit 0, every fasten.* finding passes: `fasten.length: M3x30 cap chosen, the shortest sold that fits: 25 mm
  under its head and 5 mm into base`; fasten.holes, clearance, end, engagement, seat, access all pass; assembly.order
  says "goes together in 2 steps ... nothing trapped". With 3 mm of air: M3x16 chosen, all pass.
- Impact: a part misplaced along the screw (a wrong `at` expression) is hidden by a longer screw; `cad list` then buys the
  wrong length and the joint is reported as held. Only a separately written gap fit catches it (and that is a warning).
- Fix: in fastenOf, walk `runs` in order and compare each member's reach end with the next one's start; a gap over a
  small tolerance (say 0.05 mm, FASTEN.align) is a `fasten.stack` fail naming the two parts and the gap ("bracket and
  base are 20 mm apart along the screw: a screw clamps parts that touch"). Allow it only with a declared spacer.

### F2 (medium, correctness/docs, reproduced): the assembly schema refuses keys the code reads and the README documents, so a documented assembly fails `cad check`
- Where: packages/cad/schemas/assembly.schema.json ($defs.loop: only a, b, label, note; $defs.item.motor: no `deflection`;
  $defs.fasten: `required: ["screw","through","into"]`) against lib/assembly.mjs:469 (`l.tolerance`), lib/motors.mjs:422
  (`d.spec.deflection`), lib/fasten.mjs:517 ("a set screw goes into one part whole: give it "into" alone (no through...)").
  README.md:614 ("within 0.01 mm (or `tolerance`)") and README.md:637 ("or the motor's `"deflection"` in mm").
- Repro: scratch/cad-assembly/j2.mjs (validate() from lib/schema.mjs) and j1.mjs (`cad check` on a lid with
  `"loops": [{ "a": "lid.pivot", "b": "base.top", "tolerance": 100 }]`).
- Result: `fail schema: projects/demo/assemblies/lid.json: loops[0].tolerance: not allowed here (allowed: a, b, label, note)`;
  `items[0].motor.deflection: not allowed here (allowed: model, drives, ...)`; a set screw written as the code's own message
  says gives `fasten[0]: needs "through"`. Each is a `fail`, so the check exits 1 although the code honours the key.
- Fix: add `tolerance` (expr) to loop, `deflection` (expr) to motor, drop `through` from fasten's `required` (or change the
  message to say `"through": []`). Add a test that greps every `x.<key>` the assembly reader takes against the schema
  (the docs test at test.mjs:2963 does this for one key, `linkCell`).

### F3 (medium, robustness, reproduced): the schema validator ignores `oneOf` and `minimum`, so the most-used fields of a problem file are not checked at all
- Where: packages/cad/lib/schema.mjs:27-58 handles `anyOf` only; schemas/problem.schema.json uses `oneOf` for `space`, `mill`,
  `cast`, region `through`, and `minimum` for region `steps`; assembly.schema.json uses `oneOf` for `frame.join`,
  `frame.printed`, `beam.printed`.
- Repro: scratch/cad-assembly/j2.mjs. `validate({ material:'pla', cell:1, space: 42, ... }, schema('problem'))`,
  `space: { at:[0,0], sise:[10,10] }`, `mill: 5`, `cast: 7`, `avoid:[{sweep:'x', through: 9, steps: -3}]`,
  `frame: { kind:'box', join: 42, printed: 7 }`.
- Result: no schema problem for any of them (only the unrelated `supports: needs at least 1 entries`). The same typo in
  `keep` (an array of $ref, no oneOf) is caught: `keep[0].sise: not allowed here (did you mean "size"?)`.
- Impact: "files match their schemas" passes with a misspelt key in a problem's space; the mistake surfaces later as a
  less helpful error or as a different problem being solved.
- Fix: one line in validate(): treat `oneOf` as `anyOf` (the schemas' alternatives are disjoint by type), and honour
  `minimum`/`exclusiveMinimum`; or rewrite the eight `oneOf` to `anyOf` in the schemas. Add a test that fails when a schema
  uses a keyword the validator does not implement.

### F4 (high, correctness, reproduced): motor.torque and motor.holds leave out the weight of the parts the motor moves, and pass a motor that the same report says stalls
- Where: packages/cad/lib/motors.mjs:118-133 (`loadAt` sums only `motion.loads`, the declared loads), :187-231 (torque, holds);
  the parts' masses are counted only in lib/loads.mjs (massesOf, accelChecks :181-197), which runs only when the assembly has
  a `task` or a `gravity` key (loads.mjs:225), although gravity defaults to -z everywhere else.
- Repro: scratch/cad-assembly/m3.mjs. A NEMA 17 turning a printed arm 300 x 40 x 40 mm (605 g of PLA, centre 162 mm out:
  0.605 kg x 9.807 x 0.162 m = 0.961 N m by hand; the motor gives 0.417 N m moving, 0.59 N m holding).
  A: no `loads`, no `gravity`: `motor.torque: m gives 0.417 N m at 600 rpm; no loads on what it drives, so nothing to check`
     and exit 0.
  C: `"loads": [{ "mass": 0.01, "at": "arm.tip" }], "gravity": [0,0,-1]`: `pass motor.torque: 0.417 N m there against
     0.029 N m needed, 14.18 times over`, `pass motor.holds: j holds with the power on, 20.1 times over`, and in the same
     run `fail motor.accel: j stalls: m gives 0.417 N m at 600 rpm, and the load takes 0.961 N m of it through 1:1`.
- Impact: every arm, lid or leg: the margin a maker or an agent reports from motor.torque/motor.holds excludes the arm's own
  weight and any motor riding on it; without a task or a gravity key nothing fails at all.
- Fix: have worstLoad add massesOf() (the masses mass.parts already prints, and bought parts' masses) to the declared loads,
  so motor.torque, motor.holds and motor.accel read one sum; run loadChecks whenever there is a driven joint, with the
  default gravity; say in the finding what was counted ("605 g of parts and 10 g declared").

### F5 (high, correctness, reproduced): motor.accel is wrong for a slide (lead screw or belt): inertia taken about the slide's axis, gravity as a moment about it, the result in degrees
- Where: packages/cad/lib/loads.mjs:184-196. `I += m.kg * rad * rad` (distance from the joint's axis) and
  `loadAt(...).torque` (moment about the axis) are used for every joint type; `kgmm2 = I / (ratio² eff) + rotor` with
  `ratio` 1 for a slide; the text says `°/s²` for a prismatic joint. motors.mjs:127 handles the same case correctly
  (`j.type === 'prismatic' ? dot(Z, F) : ...`).
- Repro: scratch/cad-assembly/m3.mjs D and E. A 1.26 kg block on a vertical prismatic joint, its centre 120 mm from the
  axis, driven by a NEMA 17 through `"leadscrew": { "lead": 8 }`, `"gravity": [0,0,-1]`.
  Reported: `motor.accel: s can accelerate at 757 °/s² (reflected inertia 31561.1 kg mm², 0.417 N m left after the load)`.
  By hand: reflected inertia m (lead / 2π)² = 1.26 x (8 / 6.283)² = 2.0 kg mm² (15,000 times less); the weight along the
  slide is 12.36 N (joint.moment in the same run says so), which takes 12.36 x 0.008 / (2π x 0.575) = 0.027 N m of the
  motor, not 0. With `"belt": { "teeth": 20 }`: reported 19107.1 kg mm², by hand 1.26 x (40 / 2π)² = 51 kg mm².
- Impact: every Cartesian axis (the kit's own lead-screw Z and belt X guides); with a task the figure also sets
  `task.accel` and `task.time` (loads.mjs:203-209). A heavy vertical axis is never found to stall here.
- Fix: for a prismatic joint use trainFrom().slide (mm per degree): inertia = m (slide·180/π)² / eff + rotor, gravity =
  |F·Z| · slide·180/π / 1000 / eff, and report mm/s². Add a test with a hand figure (the revolute case has one at
  test.mjs:2922; the slide case has none).

  (F5, seen in the kit's own example: `cad check arm/arm-z` on a copy of examples/bench gives
  `motor.accel: z can accelerate at 4752 °/s² (reflected inertia 413.5 kg mm², 0.034 N m left after the load)` for its
  lead-screw Z axis, a slide.)

### F6 (high, correctness, reproduced): the analysis of a flat part reads a box support as one point and crashes on a polygon, so it disagrees with the optimiser on the same problem by about ten times
- Where: packages/cad/lib/optimise.mjs:485-498 (`near(s.at, s.r, ...)` for every support and load: only `at` and `r` are read;
  `size`, `points` and `part` are not). @rulecad/topopt's discretise (topopt.mjs:155) holds every node inside a box or
  polygon, and the 3D path (analyseSolid, :509) goes through discretise and is consistent.
- Repro: scratch/cad-assembly/o2.mjs. A flat problem: PLA plate 60 x 10 x 4 mm, `"supports": [{ "at": [0.5, 0], "size":
  [1, 10] }]` (its left edge clamped), 10 N down at the right end. Beam theory (Euler-Bernoulli, F L³ / 3 E I with
  E = 2680 MPa, I = 333 mm⁴): 0.806 mm, 12.4 N/mm.
  - `cad optimise opt/beam` with `"volume": 1`: `down: moves 0.757 mm along its load, 13.2 N/mm` (right).
  - `cad check opt/bar` (the same plain plate, `"analysis": [{ "problem": "beam" }]`): `fea.deflection: moves 7.11 mm
    under 10 N, 1.41 N/mm` and `fea.strength: peak stress 90.2 MPa at (0.5, 0.5): 0.432× under pla's strength`.
  - The edge written as two point supports gives 0.809 mm, 12.4 N/mm, so the solver is right and the support is misread.
  - `"supports": [{ "points": [[0,-5],[1,-5],[1,5],[0,5]] }]` or a polygon load: `Cannot read properties of undefined
    (reading '0')`, exit 1, no file or field named.
- Impact: stiffness, peak stress and the safety factor in `cad check` and the analysis report are wrong (too weak) for any
  flat problem whose support is an edge or a pad, the natural way to clamp a bracket; the schema and topopt accept all of
  these forms.
- Fix: build the 2D analysis's fixed nodes and loads with the same region test discretise uses (export it from topopt, or
  run discretise on the part's grid as analyseSolid does), and add a test that analyses the full plate under a box-supported
  problem against the optimiser's own compliance at volume 1.

### F7 (high, correctness, reproduced): the FE results for printed clips and bent links are cached by a key that does not hold the part, so an edited part keeps its old stress
- Where: packages/cad/lib/loads.mjs:85 (clipStress: `[tris.length, tris[0], force, modulus, cell]`: the triangle count and
  the first triangle only; `nu` is left out too) and :133 (linkFE: `[tris.length, tris.slice(0, 4), O, far, force, E, cell]`).
  The other FE caches hold the whole mesh (motors.mjs:338 mountFE; optimise.mjs:470 analysis).
- Repro: scratch/cad-assembly/c1.mjs (workspace wsclip): the upright arm of test.mjs:2922 with a clip drawn as a foot, a
  neck and a head (three cuboids unioned), `"support": { "clips": ["c1","c2","c3"], "pitch": 40, "cell": 0.5 }`.
  1. neck 4 mm, fresh workspace: `pass joint.moment: ... the worst (c3) at 11.98 MPa against 39 MPa ..., 3.3 times over`
  2. neck set to 1 mm, same workspace: the same line, 11.98 MPa, pass, in 3 s (no FE run)
  3. neck 1 mm with CAD_NO_CACHE=1: `fail joint.moment: ... the worst (c3) at 41.05 MPa against 39 MPa`
  4. neck back to 4 mm, cache as left: fail at 41.05 MPa; with CAD_NO_CACHE=1: pass at 11.98 MPa.
  The key recipe alone (x/key2.mjs) also collides for a link whose pocket goes from 1 to 5 mm deep, and for a slot moved
  along a link (same volume, so the same force).
- Impact: the edit-check loop the kit is built round returns a pass for a clip made four times thinner, until `.cache` is
  deleted. (Also: a fail at a margin of 0.95 reads "1 times over".)
- Fix: hash the whole mesh (as mountFE does) plus nu and a version number in both keys; add a test that changes a part
  without changing its triangle count and expects a new figure.

### F8 (high, correctness, reproduced): a fit with a negative `min` passes any amount of overlap between its two parts, and switches the overlap check off for them
- Where: packages/cad/lib/assembly.mjs:883 (`const ok = vol > 0.01 ? lo < 0 : gap >= lo && gap <= hi`: the overlap, in mm³, is
  never held against `min`, in mm) and :833 (`allowed`: any fit with `min < 0` exempts the pair from the overlap check; the
  same in clashesOf :1059, so sweeps too).
- Repro: scratch/cad-assembly/j4.mjs. A 10 mm cube (`knob`) placed into the top of a block (`base`) with
  `"fits": [{ "a": "knob", "b": "base", "min": -0.05, "max": 0.1, "note": "Pressed in" }]`:
  0.05 mm in: `pass fit: Pressed in: press fit, 5 mm³ overlap`; 1 mm in: `press fit, 100 mm³ overlap`, pass;
  8 mm in: `pass overlap: no parts overlap (2 object instances)` and `pass fit: Pressed in: press fit, 800 mm³ overlap`.
  With `min: 0` the same placement fails overlap.
- Impact: the README's first assembly (`"min": "-x1c.hole_comp"`, README.md:366) is this form: a keycap placed millimetres
  through its stem passes both checks. The message even prints the overlap, but nothing judges it.
- Fix: for a negative `min`, measure the interference as a depth (the fit package's closest() already works on faces: the
  deepest penetration, or the overlap volume over the contact area) and hold it to `min`; failing that, cap the overlap by
  a volume the fit states. Keep exempting the pair from the general overlap check only while that holds.

### F9 (medium, usability, reproduced): a gap fit outside its range is only a warning, so `cad check` exits 0 with parts that do not fit
- Where: packages/cad/lib/assembly.mjs:899 (`f(worst.ok ? 'pass' : 'warn', ...)`).
- Repro: scratch/cad-assembly/j4.mjs last case and f1.mjs case 2: `warn fit: Sits on: closest gap 3 mm, wanted 0 to 0.1 mm`
  and exit 0. A fit of `min: 5, max: 1` is accepted and reported as "wanted 5 to 1 mm".
- Impact: the fit range is the user's own requirement and the reason a "fit" assembly exists; scripts, `cad kit` and agents
  that key on fails or the exit code pass a design whose parts are 3 mm apart. Every other check in this unit that holds a
  number to a stated limit fails on a miss.
- Fix: make it a fail (or fail beyond a tolerance, warn inside it), refuse `min > max` by name, and say so in the change note
  as a behaviour change.

### F10 (medium, correctness, reproduced): a fasten never looks at the plastic round the far hole, so a pilot or an insert hole with almost no wall passes; the holes fit it replaces did look
- Where: packages/cad/lib/fasten.mjs:668-696 (the far end is read along the axis only: mouth, diameter, depth) and
  :828-838 (engagement held to a length alone). The older holes fit (assembly.mjs:946) samples a ring of points round each
  screw ("no material ... from the screw on N of 8 sides"); `fasten.suggest` (assembly.mjs:1004) tells users to swap to a
  fasten, and README.md:483 says a fasten "lines their holes up as a holes fit does".
- Repro: scratch/cad-assembly/f5.mjs. The base's depth set to 4 mm, so its 2.9 mm M3 pilots have 0.55 mm of PLA each
  side: every fasten finding passes (`fasten.engagement: 5 mm of thread in pla (a plastic), 10 turns`). At 3.2 mm deep
  (0.15 mm walls) there is still no warning. A 4 mm heat-set insert hole in a 5 mm deep part (0.5 mm walls) passes too.
  `cad check demo/base --set depth=4` says nothing about the wall either.
- Impact: a boss too thin to hold its thread is reported as a sound screwed joint, with a tightening torque.
- Fix: reuse `ring()` (fasten.mjs:220, already used for the seat) at mid-depth of the far hole: material all round out to
  the thread's own boss wall from the rule set (an insert's `boss` figure; for a pilot, say one diameter) or a `fasten.wall`
  warning with the thinnest side.

### F11 (medium, api, reproduced): `cad machine` and `cad plot` do not carry the acceleration `cad check` says it planned; the figure passes between them as hidden state on the built assembly
- Where: packages/cad/lib/loads.mjs:206 (`s.task.accel = ... 0.7 * worst`, set inside a check), :229-230 (`s.jointLoads`,
  `s.task.deflection` likewise); lib/machine.mjs:73 (`accel: s.task.accel ?? 500`); bin/cad.mjs:1158-1160 (machineCommand
  builds the assembly and never runs the check).
- Repro: scratch/cad-assembly/wsclip, `cad check home/arm2` then `cad machine home/arm2 --json` (the two-link arm of
  test.mjs:2922, lighter, no `task.accel`): check says `task.time: ... at up to 20595 mm/s² at the tool, planned at 14417`;
  the machine description has `"task": { ..., "accel": 500 }`. With heavier links (`home/arm`) the check says both motors
  stall and "planned at 0" (and "takes Infinity s"), and the machine description still says 500.
- `cad plot` takes its acceleration from the same place (machine.mjs:172, read, not run).
- Impact: the description handed to the firmware and the step files do not follow the motors' limit the check worked out
  unless the user copies it into `task.accel`; and which figure a caller sees depends on whether checkAssembly happened to
  run on the same object first (lib/buildpage.mjs does, `cad machine` does not).
- Fix: compute the planned acceleration in one function both read (taskOf or a `planOf(s)`), with no writes to `s` from
  inside checks; `cad machine` should refuse or warn when a driven joint stalls.

### F12 (medium, api, reproduced): for a slide, motor.torque's `values.available` is in N m while `values.needed` is in N
- Where: packages/cad/lib/motors.mjs:215 (`values: { available: avail * main.reduction * main.η, needed: main.load.torque }`;
  the text three lines up converts to newtons through `gives`).
- Repro: scratch/cad-assembly/m1.mjs M3: lead screw of 8 mm lead, 12 N on the slide: text `188.4 N there against 12 N
  needed, 15.7 times over`; JSON `{"available":0.2399,"needed":12,"margin":15.70}`.
- Impact: an agent or script reading `--json` (the documented way) gets a ratio of 0.02 from the two values; only `margin`
  is right.
- Fix: put the same converted figure in `values.available`, and add `unit: 'N' | 'N m'` to the values.

### F13 (medium, robustness, reproduced): duplicate ids are accepted in a hand-written assembly: two joints of one id move together, two items of one id give an error about the wrong thing
- Where: packages/cad/lib/assembly.mjs:188 and :422 check an id's form only; `index` (:379) and every `joints.find((x) =>
  x.id === ...)` take the first or the last. `cad add` refuses duplicates (lib/edit.mjs:84), reading a file does not.
- Repro: scratch/cad-assembly/j3.mjs. Two revolute joints both called `hinge` (a lid and a knob): exit 0, `2 poses checked`,
  both turn on the one pose value, nothing said. Two items called `lid`: `joint hinge: knob has no anchor "hinge"`.
  Two wires with id `a` (w1.mjs): both listed as `a`.
- Fix: refuse duplicate item, joint and wire ids at build with both entries named ("joints 1 and 3 are both 'hinge'").

### F14 (medium, robustness, reproduced): a malformed assembly or problem surfaces as a JavaScript TypeError: an assembly is built before its schema is read, and a problem's schema passes the mistake (F3)
- Where: packages/cad/bin/cad.mjs:1230 (the assembly's schema findings are gathered after buildAssembly has returned; the
  earlier review's fix, "a check reads the object against its schema before building it", was made for objects, :566).
- Repro (scratch/cad-assembly/f2.mjs, j1.mjs, j3.mjs, o2.mjs, o3.mjs), each exit 1 with only this text:
  - `"fasten": { ... }` (not a list): `(a.fasten || []).map is not a function`
  - `"fasten": [null]`: `Cannot read properties of null (reading 'at')`
  - `"joints": { ... }`: `(a.joints || []) is not iterable`
  - `"repeat": { "x": { "count": 0, "step": 12 } }` (a count from an expression can be 0): `Cannot read properties of
    undefined (reading 'extra')`
  - problem `"space": 42`: `Cannot read properties of undefined (reading 'map')`; `"space": { "at": [..], "sise": [..] }`:
    `a grid needs whole numbers of cells (got NaN × NaN)`
  - `--sweep --steps -3`: `Invalid array length`
  - an expression that comes to NaN (`"min": "0/0"`, `"length": "0/0"`): `is not a finite number`, with no field named
- Fix: validate the assembly file against its schema first and stop on fails (as objects do); refuse a repeat count under 1
  and steps under 1 by name; have `num()` errors carry the path of the field being read.

### F15 (low, robustness, reproduced): several numeric inputs are taken without a range check and give nonsense findings instead of a refusal
- Repro (scratch/cad-assembly/m2.mjs, w1.mjs, j1.mjs):
  - `"leadscrew": { "lead": 8, "diameter": 0 }`: `motor.torque: -1070227324049060100 N there ...` and `pass motor.holds:
    ... the gears (-326624787063907500% forwards ...) is what holds it`; `"friction": -0.5` and `"belt": { "pitch": -2 }`
    likewise (motors.mjs:67, :71: only `lead` and `teeth` are checked).
  - motor `"current": -1`: `-0.209 N m there ... A ratio of -1.4:1 would give it 2 times`; `"margin": -1`, `"duty": 5`,
    `"duty": -1` accepted silently (motors.mjs:150, :175, :237).
  - `"gravity": [0, 0, 0]`: `joint.moment: ... NaN N m tipping, NaN N across and NaN N along it` (loads.mjs:54).
  - a wire's `"current": -5` passes; `"to": "arm"` (an item, not an anchor) is silently dropped from the route and the
    wire reported as 40 mm long (wires.mjs:41 checks `via` but not the two ends; :76).
  - motor `"speed": "300"`: the schema types speed, margin and duty as expressions, the code uses them raw
    (motors.mjs:162, :175, :237): `performance: speed is the output's, in rpm, 0 or more (got "300")`.
  - a pose that sets a joint which follows another is ignored without a word (model-link jointValues).
- Fix: one small `positive(what, x)` / `within(what, x, lo, hi)` helper used where each figure is read, as fasten.mjs
  already does for `length` and `torque`.

### F16 (low, usability, reproduced): messages for a wrong problem file that point the wrong way
- Repro (scratch/cad-assembly/o3.mjs): `"cell": 500` and `"force": [0, 0]` both give `cell 0's stiffness is NaN: every
  cell needs a stiffness above 0 (a density, modulus or thickness is 0, negative or not a number)`; `"stress": 0` gives
  `the volume is a share of the space, from 0 to 1 (got undefined)`; a problem with neither volume, stress nor strain gives
  `(top): needs "volume"` (stress or strain would do); several messages name no file (`the cell size must be more than 0
  mm`). `"fasten"` with `"at": []` says `no holes found in undefined`; `"length": 1e9` says `the design has no 3D shapes`;
  an anchor's `ref` parallel to its axis says `an anchor axis has no length`.
- Fix: check a zero force, a cell bigger than the space and a stress of 0 where the problem is read (readOne), each with the
  file and field.

### F17 (medium, maintainability, read): the two largest files are single functions of hundreds of lines with lines up to 700 characters, and the small vector helpers are written out again in almost every file
- Evidence (scratch/cad-assembly/x/metrics.mjs): `fastenOf` is one function of 463 lines and 60,000 characters (fasten.mjs:486-948),
  whose per-screw closure runs from :591 to :920; fasten.mjs has 162 lines over 200 characters and 16 over 400 (longest 712).
  `buildAssembly` 260 lines, `checkAssembly` 228, `readOne` (optimise.mjs) 235. assembly.mjs has 41 imports and calls 25
  check modules in a fixed order (:1008-1031) that matters (loadChecks writes what taskChecks reads, F11).
  `dot` and `cross` are defined 8 times in this unit, the `named(part, name)` predicate 7 times, `top(name)` 12 times
  (and not identically: wires.mjs:73 splits on `.` only, the rest on `.` or `@`), `rowsAt` 4 times.
- Other small things read: assembly.mjs:137 destructures `translate, rotate, deg` it never uses; loads.mjs:199-206 computes
  `frame` and then `void frame`; fasten.mjs:585 aliases `clrOf = clr` because :709 shadows `clr`; optimise.mjs has two
  identical volume functions (:450, :591) and a doc comment written twice (:370, :388); the JSDoc for `optimised`
  (:284-290) sits above `holdEmpty`, so the exported function has none; motors.mjs:246-249 and loads.mjs:63-64 repeat a
  comment; magnets.mjs:64 gives a zero-length axis in its no-matrix branch where pins.mjs:78 has it right.
- Why it matters: the fasten and assembly code is correct in most of what I tested, but each new case has been added in
  place; the next contributor (or agent) has to hold a 330-line closure with 40 live variables in mind to change one check.
- Fix: no rewrite. Split fastenOf by its own section comments into functions that take and return plain data (axesOf,
  seatOf, endOf, lengthOf, engagementSays, seatSays, hardwareOf): the comments already mark the seams. Move the vector
  helpers and `named`/`top` into one small module (lib/vec.mjs, lib/names.mjs). Wrap lines at the repo's own limit.

### F18 (low, docs/maintainability, read): the working figures of the motor, load, seat and power checks are bare literals, where fasten.mjs sets the pattern of naming each with its rule, kind, source and date
- Evidence: fasten.mjs:43-50 (`FASTEN`: align, size, proud, floor, square, countersink, each with rule/kind/source/checked).
  Against it: motors.mjs:73 (belt efficiency 0.95), :67 (lead screw friction 0.2, diameter 8), :175 and :423 (margin 2),
  :237 (room 25 °C), :478-481 (0.5 mm slack, 0.2 mm tight, 1.5 diameters of grip), :405 (8 mm ball); loads.mjs:74 (X0, Y0:
  sourced in a comment, good), :113/:123 (margins 1 and 2), :174 (ringing past 3 x Hz), :206 (0.7 of the limit);
  power.mjs:24 and :28 (a servo draws 0.7 A, a board 0.1 A); grip.mjs:17 (0.6 of stall torque); seats.mjs:37, :115-116;
  machine.mjs:73 (accel 500), :19 (home at a rate / 8, back 3 units); assembly.mjs:1053 (0.05°), :841 (0.01 mm³).
- Impact: the kit's promise is that every figure a check rests on can be traced and replaced by a measurement; these cannot,
  and a finding that rests on one does not say so.
- Fix: a `MOTOR_CHECK` / `LOAD_CHECK` table in the FASTEN shape, named in each finding's `refs.rests`.

### F19 (high, correctness, reproduced): the analysis reads peak stress at cell centres, so on four or five cells through a member the safety factor is 15 to 22% too high and `min_safety` passes a part that beam theory fails
- Where: packages/cad/lib/optimise.mjs:521-531 (`measures`: the largest of `a.stress[c][e]`, a cell's stress at its centre,
  used as "the largest stress in the part"); bin/cad.mjs:393-409 turns it into `fea.strength` and holds it to `min_safety`.
  The kit knows the effect and corrects for it in one place only: motors.mjs:385-386 ("across k cells, bending reads
  (k - 1) / k of the surface's": `lift = across / (across - 1)`).
- Repro: scratch/cad-assembly/o4.mjs. A PLA cantilever 100 x 10 x 4 mm, its end held at three points down the edge, 10 N at
  the tip, `"analysis": [{ "problem": "beam", "cell": c, "min_safety": 3 }]`. Beam theory (σ = F L c / I): 15.0 MPa at the
  root's surface, 2.60 times under PLA's 39 MPa: it should fail a minimum of 3.
  | cell | cells through the depth | peak stress reported | safety reported | fea.strength |
  |---|---|---|---|---|
  | 1 mm | 10 | 17.7 MPa (with the supports' concentration) | 2.2 | fail |
  | 2 mm | 5 | 12.7 MPa | 3.08 | pass |
  | 2.5 mm | 4 | 11.7 MPa | 3.32 | pass |
  | 5 mm | 2 | 6.23 MPa | 6.26 | pass |
  The deflection is right throughout (3.67 mm at 1 mm cells against 3.73 by F L³ / 3 E I). Four cells is the count the
  check itself treats as enough (`fea.coarse` warns only under four), and `fea.settled` judges stiffness, not stress.
- Impact: the number a user is told to report ("the safety factor, and where the peak stress is", AGENTS.md) errs on the
  unsafe side for bending, the usual load of a bracket or lever, on the default cells.
- Fix: scale a member's bending stress to its surface as mountFE does (or extrapolate from the two cells nearest the
  surface), say the scaling in the finding, and make `fea.settled` judge stress as well where `min_safety` is given.
  A test: the cantilever above against F L c / I at 4, 5 and 10 cells.

### F20 (medium, tests, read and partly reproduced): the tests are strong where they exist but none covers the places where the high findings sit, and the one test file cannot be run in parts
- What is there: 168 top-level tests and about 2,550 assertions in packages/cad/test.mjs (7,386 lines). The fasten and motor
  tests carry their hand sums in comments with each figure's source (test.mjs:596-606 for fasten.load; :645 for the motor's
  share) and try the failing side of each check (a moved hole, a short screw, a long one, a nut on a blind hole).
- What is missing, each of which would have caught a finding above: a fasten whose parts are apart (F1); motor.torque on an
  arm's own weight (F4); motor.accel on a slide with a hand figure (F5: test.mjs:2945 asserts only `alpha > 0`); an analysis
  under a box or polygon support (F6); an edit that keeps a part's triangle count (F7: every cached FE figure is tested
  once, cold); a press fit pushed too far (F8); stress against a closed form (F19); every documented key against the schema
  (F2: test.mjs:2963 does it for `linkCell` alone); cylindrical, path and ball joints in an assembly (they are tested in
  @rulecad/model-link, well, and nowhere at this level).
- Most assertions are regular expressions on the CLI's sentences. That pins the wording (good for a tool whose words are
  its interface) but a changed number inside a sentence is only caught where the pattern spells it out.
- The file took over 70 minutes here without finishing and the `test` workflow takes about two hours on GitHub
  (`gh run list`: 1h58m and 2h8m on 26 Nov). A contributor cannot run "the assembly tests".
- Fix: split test.mjs by the README's sections (assemblies, fasten, joints, motors, machines, problems, frames) with the
  shared helpers in one module; add the nine cases above, each a few lines on the existing helpers.

## References the formulas were checked against

| What | Reference | How |
|---|---|---|
| Joint transforms, `turn` = Rz·Ry·Rx, rigid inverse | Rotation matrices as in Craig, Introduction to Robotics, ch. 2, written out independently in x/joints.mjs | run |
| Cantilever deflection and root stress | Euler-Bernoulli: δ = F L³ / 3 E I, σ = M c / I (Gere and Timoshenko) | run: 3.67 mm against 3.73; stress see F19 |
| Lead screw efficiency and self-locking | Shigley, power screws: η = tan λ / tan(λ + φ); locks when λ < φ | run: 0.575 at 8 mm lead, μ 0.2 |
| Force from torque through a screw or belt | F = 2π η T / lead | run: 188.4 N, 367 N, 62.3 N |
| Clamp from tightening torque | T = K d F, K = 0.2 (Shigley ch. 8) | run: 0.3 N m on M3 gives 500 N |
| Seat pressure | F / (π/4 (D² - d²)) | run: 14.2 mm², 35.3 MPa |
| Screw group under a moment | Elastic method: shear in proportion to distance from the centroid; NEMA 17 pattern T / 4r | run: 4.562 N at 0.4 N m |
| Slip margin | μ Fp / (S + μ T) | run: 10.86 |
| Stepper torque at speed | Corner speed 60 V / (2 L I steps) rpm, flat below, 1/speed above (README's own statement) | run: 285.7 rpm on 12 V; 0.2694 and 0.2828 N m |
| Reflected inertia of a slide | m (lead / 2π)² (standard motion sizing) | hand: 2.0 kg mm² against the reported 31561 (F5) |
| Wire gauge | AWG: d = 0.127 mm x 92^((36 - n) / 39) (ASTM B258) | run: awg22 = 0.326 mm² |
| Press-fit hoop stress | Lamé thick cylinder on a rigid shaft: σ = E (u / a) K / (K + ν), K = (b² + a²) / (b² - a²) | read: motors.mjs:484 matches |
| Bearing static load | ISO 76: P0 = max(Fr, 0.6 Fr + 0.5 Fa) for a single-row deep-groove ball bearing | read: loads.mjs:74-80 matches |
| Planetary train | Willis: ωs + (R/S) ωr - (1 + R/S) ωc = 0 | read: assembly.mjs:538 matches |
| Worm ratio, rack travel | starts / teeth; π d / 360 mm a degree | read: assembly.mjs:662, :723 match |
| Lowest mode from static drop | f = (1 / 2π) √(g / δ) | read: loads.mjs:174 matches |

## README claims run as written (11 held, 2 did not)

Held: the first fasten example (anchors); the second form (`holes`, `nut`, `washer`); `cad add fasten ... --screw
"M3 cap" --through bracket --into base --at bracket.h1,bracket.h2`; `cad list` counting screws by name and pack; the
joint table's six types and "an angle with no limits goes from -180 to 180", "a distance needs both limits"; poses checked
one by one with what is the same said once; `--sweep` and `--sweep <joint>`; a ball joint's `cone`; the lead-screw
and belt slide and `motor.holds`; the 17HS4401 figures; `cad optimise` caching and its report line.
Did not hold: a loop's `tolerance` and a motor's `deflection` are refused by the schema (F2).

## Coverage

Read in full: packages/cad/lib/assembly.mjs, fasten.mjs, motors.mjs, optimise.mjs, loads.mjs, machine.mjs, drive.mjs,
wires.mjs, pins.mjs, magnets.mjs, seats.mjs, gait.mjs, grip.mjs, power.mjs, fixings.mjs; packages/model-link/model-link.mjs
lines 283-397; packages/cad/lib/schema.mjs; README.md lines 356-642 and 1485-1722; AGENTS.md.
Read by structure (every key, and the fit, fasten, joint, loop, planetary, pins, magnets, anchor, join and beam operation
definitions in full): schemas/assembly.schema.json, schemas/problem.schema.json.
Skimmed: lib/motorsvg.mjs (its first 26 lines and exports only); packages/cad/test.mjs (all 168 titles; read in full:
lines 296-450, 591-655, 1188-1233, 1974-2042, 2922-2961, 3012-3034); bin/cad.mjs (the optimise, analysis and machine
commands); docs/review-2026-11.md (to avoid repeating it).
Not covered, or too thinly to judge: gear meshes, planetaries, worms and bevels (read and checked against Willis and the
ratio formulas, never run); gait, grip and power checks (read only); pins, magnets, bearing seats, shaft fits and running
fits (read; their tests read, not run); the mount's FE (mountFE) and its numbers; 3D problems, analyseSolid, printable
cleaning and sweeps inside problems (not run); drive.mjs and motorsvg.mjs pictures (not rendered); `cad plot` and step
files; frames, beams, joins, guides and panels as they pass through assembly.mjs (other units); Windows.
Spot-check of the earlier review: "a check reads the object against its schema before building it" holds for objects
(bin/cad.mjs:566) and was not carried to assemblies (:1230), see F14.
Limits: a small shared machine, so no whole test file and nothing over three minutes; CI for the head commit was still
running when I looked (three `test` runs in progress at about 50 minutes).

Addendum (second run, 27 Nov): the first run finished this report but not the JSON. F1 (scratch f1.mjs: M3x16 and M3x30 chosen across 3 and 20 mm of air, all pass, exit 0) and F8 (j4.mjs: press fit passes 800 mm³ of overlap) were re-run and still reproduce at e71ed25. JSON saved to cad-assembly.json.

REPORT COMPLETE
