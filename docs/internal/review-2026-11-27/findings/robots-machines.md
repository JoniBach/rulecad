# Review: robots and machines (robots-machines)

Files finished: all in scope (see Coverage at the end).

Reviewer's unit: packages/robots (kinematics, reach, svg, toolpath, gait, tests, README), the arm and leg machines in create-rulecad and examples/bench (send.mjs, arm.ino/leg.ino, STREAMER.md), scripts/firmware.mjs, cad/lib/{machine,gait,player}.mjs for context, docs/guides/machines.md, docs/robots-gap-analysis.md. Review checkout at e71ed25. Scratch scripts are in scratch/robots-machines/ (readme.mjs, kin.mjs, svg.mjs, steps.mjs, quant.mjs, gait.mjs, tips.mjs, tips2.mjs, iknum.mjs, ramp.mjs, sim-d.mjs) with a copy of examples/bench in bench/; avr8js 0.21.1 and the compiled sketch in /tmp/rulecad-review/scratch/robots-machines/.

## Assessment

@rulecad/robots is the best kind of small library: 1,630 lines, no dependencies, plain data in and out, every refusal named with a code and a sentence, and the mathematics right wherever I checked it against an independent reference (forward kinematics and the Jacobian by hand and by finite differences, two-link inverse kinematics at its boundaries and limits, Yoshikawa's measure, Grbl's junction formula, SVG's arc conversion and flatness bound). The numeric solver found all 600 random reachable targets on three awkward chains. The README reproduces exactly and carries its formulas and sources. Its tests derive their numbers by hand.

What holds it back is the last metre to the motors. The streamer and its sender are carefully engineered (a simulated Uno and Mega, measured loop ceilings, flow control by answer) yet the sender ends every job with `d`, which the streamer obeys at once while up to twelve blocks are still queued: reproduced on the simulated Uno, the drivers go off and the end of every drawing and gait is lost, the leg never returning to its pose. The simulation hides it because it waits for the queue before `d` and counts STEP edges regardless of ENABLE. The protocol also has no timeouts, reset detection or line integrity, and homing a broken switch grinds a joint into its stop for 60 s. Smaller gaps: no check of step resolution against the drawing tolerance, unvalidated maxRate, gaits with a two-foot moment can never fail, a tautological clearance check, minor SVG unit errors, and 73 template files copied with partial equality tests. None of it has met hardware; F1, F8 and F9 are what a first bench session will hit.

## Findings

### F1 (high, reproduced). send.mjs turns the drivers off while the last blocks are still queued and running

- Where: examples/bench/projects/arm/send.mjs:146 (the line list ends with `'d'`) and :131-136 (each line sent as soon as the last is answered); arm.ino:159 (`d` is obeyed at once: `digitalWrite(ENABLE_PIN, HIGH)`, never queued), arm.ino:170 (up to QUEUE-1 = 11 blocks are queued ahead of the one running). Same in leg/send.mjs and both create-rulecad copies (byte-identical).
- What happens: a `m` line is answered `ok` when it is queued, not when it has run. The sender's final `d` therefore arrives while up to 11 blocks plus the running one are still to be stepped, and the streamer disables the drivers immediately. The motors go slack and the end of the job is lost: on the arm the last travel home; on the leg the whole `return` move to the pose (one long block) and part of the last cycle. The drivers ignore the remaining STEP pulses, so the streamer's own position count (`?`) then disagrees with the machine.
- Why the tests miss it: scripts/firmware.mjs:276-289 (the simulation) waits for the queue to empty ("the last blocks are still running when their lines are answered") before it sends `d`, so it does not do what send.mjs does; and it counts STEP edges, which happen whether or not ENABLE is high. dryRun treats each block as finished before the next line.
- Reproduced: scratch/robots-machines/sim-d.mjs (in the review checkout) compiles arm.ino for the Uno, runs it on avr8js 0.21.1 through scripts/firmware.mjs's own `uno()` board, sends `e`, eight blocks of 2000 steps at 4000 steps/s, then `d` straight after the last `ok`, exactly as send.mjs orders them, and watches ENABLE (D8, PORTB bit 0). Output: `d -> ok at 0.000 s after the last block was answered` and `axis 0: 16000 steps of 16000; 15895 of them after ENABLE went high (drivers off)`. A file of up to 12 blocks never moves the motors at all; a longer one loses its last 11 or 12.
- On the kit's own files (cad machine and cad plot run in a scratch copy of examples/bench): the arm's test drawing ends with eleven 46 ms draw blocks, a 96 ms draw block and the pen-up, 0.70 s of its 14.78 s; the drivers go off with the pen still down in the middle of the last stroke. The leg stand's gait ends with eleven gait blocks and the `return` move (-6307 and -218 steps), 3.43 s of its 13.66 s: the leg goes slack mid-cycle and never returns to its standing pose.
- Fix: make `d` (and `p`/`e` if wanted) wait for the queue like `h` does (`if (running || count()) return false;` in obey), or have send.mjs poll `?` until `... 0` and no motion before sending `d`. Make the simulation send exactly send.mjs's lines and watch the ENABLE pin against the last step edge.

### F2 (medium, reproduced). stepBlocks never compares the step resolution with the drawing tolerance

- Where: packages/robots/toolpath.mjs:232 (`toSteps` rounds every waypoint to whole steps) and :290-292 (the only findings are `steps.blockTime` and `steps.rate`).
- planToolpath passes "within 0.1 mm of straight", and stepBlocks then quantises each joint to its step size with no check. Repro (scratch/robots-machines/quant.mjs): a 35 mm circle on the README's arm and sheet, replayed through `replay` with N steps per degree on both joints:
  - 0.5 steps/deg: worst pen-down point 2.927 mm off the circle; findings `[]`
  - 2 steps/deg: 0.973 mm; `[]`
  - 10 steps/deg: 0.247 mm; `[]` (a direct-drive 200-step motor at 1/16 is 8.9 steps/deg)
  - 71.1 steps/deg (the README's 1/16 with an 8:1 ratio): 0.048 mm
- Impact: a maker with a direct-drive or low-microstep arm gets a pass and a drawing 2 to 30 times worse than the tolerance they asked for.
- Through `cad plot` this is covered elsewhere: packages/cad/lib/task.mjs:128 puts each joint's step resolution in the task's accuracy budget. A JavaScript developer using @rulecad/robots alone has no such check.
- Fix: in stepBlocks, compute the tool error of half a step on each axis (|J column| x 0.5 / stepsPerUnit, worst over the plan's poses) and warn (`steps.resolution`) when it exceeds plan.tolerance / 2; or replay and measure.

### F3 (medium, reproduced). stepBlocks accepts nonsense maxRate values silently

- Where: packages/robots/toolpath.mjs:212 (`maxRate` copied with no check), :278 (`if (axes[k].maxRate && steps[k])`).
- Repro (scratch/robots-machines/steps.mjs): `maxRate: 'fast'` and `maxRate: 0` are silently ignored (no rate cap at all, no finding); `maxRate: -5` is accepted, every move is "slowed" (vLimit negative) and the README drawing's time becomes 3081 s. stepsPerUnit is validated by name; maxRate, its neighbour, is not. gaitBlocks does validate its maxRate (toolpath.mjs:377), so the two block makers disagree.
- Fix: refuse maxRate that is not a finite number above 0, as gaitBlocks does.

### F4 (medium, reproduced). Pen-up travel is timed in tool space, so a joint move that barely moves the tool asks for any step rate at all

- Where: packages/robots/toolpath.mjs:89-95 (travel is a joint-space move chopped at 5 degrees), :275-283 (each block's speed limit is the tool's `speed` over its chord; `rate = major / length`).
- Repro (steps.mjs): planar2R(100, 100), two strokes near the shoulder (the arm folded), 20 steps/deg, speed 40 mm/s, no maxRate: the worst travel block is 100 steps over 0.17 mm of tool, peak 17592 steps/s, with no finding. send.mjs then refuses it at 8000 (good), but the library user is told nothing, and the README's own 'maxRate is optional' wording invites this.
- Fix: for travel (and any move), cap the block's rate by a joint-space speed as well (a default per-axis maxRate, or `travelSpeed` in degrees/s), and warn when no axis has a maxRate.

### F5 (medium, reproduced). A gait with any two-foot moment can never fail on balance

- Where: packages/robots/gait.mjs:141 (`standing` needs three feet down in every frame), :144-147 (only a `standing` gait can fail), :149 (`ok: !(standing && !stable)`).
- Repro (scratch/robots-machines/gait.mjs): a 200 x 120 mm quadruped, trot with `com: [500, 0, 0]` (the centre of mass 400 mm outside every foot) returns `ok: true` with only an info finding ("quasi-static ... the worst moment is 422.6 mm off the support line"). The same holds for the `walk` pattern (duty 0.65), which has three- and four-foot frames that could be checked and are not.
- The README says a trot gets "no stability claim", so this is documented; but `ok: true` is still the result an agent or a cad check reads, and the frames that do stand on three or four feet are never judged.
- Fix: judge the frames with three or more feet down even when others have two, and return `ok: false` (or at least a warn) when the centre of mass is outside every support polygon by more than the body could plausibly swing; never `ok: true` with no warn for a centre of mass outside all feet.

### F6 (low, reproduced). footLoads gives a negative load on a stable four-foot stance

- Where: packages/robots/gait.mjs:67-71 (minimum-norm solution of the three balance equations).
- Repro: `footLoads([[0,0],[1,0],[1,1],[0,1]], [0.9,0.9], 10)` returns `[-1.5, 2.5, 6.5, 2.5]`: the foot at the origin pulls the ground, although the centre of mass is inside the triangle of the other three and a non-negative spread exists. In gait(), such a frame is flagged `tips: true` with a margin of 20 mm inside (tips.mjs: com [25, 40], frame t=0.042, loads 5.91, 1.98, 3.90, -0.02). End to end no false fail was found (tips2.mjs searched 2 x 21 x 21 centres of mass), because the real tipping frames dominate; but the per-foot loads and `tips` flags in frames are wrong, and the torques use max(0, load).
- Fix: solve with non-negative loads (drop a negative foot and re-solve with the rest, or a small NNLS), and say in the README that four-foot loads are an assumption (statically indeterminate).

### F7 (low, reproduced). gait() options that are not checked

- `steps: 0` gives `ok: true` and "statically stable: the least margin is Infinity mm, at 0% of the cycle" (gait.mjs:103, no check); `steps: 2.5` runs 3 frames.
- `friction` is accepted, never used, and returned (gait.mjs:103, :149); `friction: -1` passes. No slip check exists, but the option suggests one.
- A custom pattern's phases are not validated: a phase of -1 gives `s` below 0 and a foot placed outside its stride with `ok: true`; a NaN phase surfaces as an unrelated `ik.target` refusal.
- `legTorques(c, q, [0, 0])` returns `[NaN, NaN]` (serialised as nulls) rather than refusing.
- `summary.clearance` is the highest swing lift (gait.mjs:142 `peak`), not the least clearance, and the `clearance` minimum computed at :132 is dead code.
- Fix: validate steps (integer >= 4), phases (finite, 0 to 1), force (three finite numbers); drop or implement friction; rename clearance to `lift` or report the minimum.

### F8 (medium, read). Homing with a broken or unplugged switch drives the joint into its hard stop for 60 seconds

- Where: arm.ino:125-136 (`home()`: steps while the switch reads HIGH, gives up only after 60 s); arm.ino:114 (`INPUT_PULLUP`: an open circuit reads HIGH, the same as "not pressed"); send.mjs:71-73 (`homeLines`: rate maxRate / 8, no travel limit); cad/lib/machine.mjs:19 (`rate: Math.round(maxRate / 8)`).
- On the worked arm (cad machine arm/arm in a scratch copy: stepsPerUnit 168.9 steps/deg, homing rate 1000 steps/s) a minute is 60000 steps, 355 degrees of the `out` joint, whose whole range is -116 to 125 degrees. A cut wire, a switch on the wrong pin or a normally-closed switch wired as normally-open never "closes", and the joint grinds into its stop (or the printed gear strips) for a minute. During homing the streamer reads no serial, so `!` cannot stop it.
- Fix: send the most steps a home may take (the joint's travel from its limits plus a margin, which machine.json already carries) as a fifth `h` argument and stop with `error: endstop` past it; optionally check the switch reads open before starting.

### F9 (medium, read). The sender has no timeout, no reset detection and no line integrity check

- Where: send.mjs:127 (an answer is any line starting `ok` or `error`; everything else, including a fresh `streamer ready`, is only printed), :132 (`await new Promise(...)` with no timeout), :130 (the greeting is only compared if one arrived: `greeting != null && ...`).
- A lost newline, a board reset mid-job (brown-out, USB glitch) or a board running another sketch leaves `send.mjs` waiting forever, silently; after a reset the streamer's position is 0 and the job cannot resume where it was. A corrupted digit (no checksum or line number) is a different valid block and the machine silently loses position. If no greeting arrives at all (wrong sketch, a board that does not reset on open), the sender streams anyway.
- On an error answer the sender writes `!` and throws, and the catch calls `process.exit(1)` at once (send.mjs:133, :156): the `!` is queued on an fs WriteStream that may not have flushed (suspected, not reproduced: no board). Ctrl-C has no handler: the board finishes up to 12 queued blocks with the drivers on. While a line is pending (queue full) the streamer reads nothing (arm.ino:187), so a `!` sent then would wait for room anyway.
- Fix: a per-line timeout (the block's planned time plus a margin), abort on an unexpected `streamer ready`, require the greeting, optionally a line number or checksum echoed in `ok`; on error or SIGINT send `!` then `d` and wait for the write callback before exiting; let the streamer read `!` even when a line is pending.

### F10 (medium, read). cad's gait clearance check restates the input lift and cannot find a dragging foot

- Where: packages/robots/gait.mjs:142 (`summary.clearance` is `peak`, the highest swing-foot height over the cycle; the least clearance computed at :132 is never used); packages/cad/lib/gait.mjs:41-42 (`gait: the swing foot clears the ground by <summary.clearance> mm (wanted lift x 0.5)`).
- The swing foot follows a prescribed sine arc of height `lift`, so the peak is `lift` (the test at robots/test.mjs:713 checks exactly that: `clearance - 15 < 2`). The check therefore passes whenever lift is above half of itself, i.e. always, unless the user sets `gait.clearance` above lift. It never looks at the shin or knee against the ground, nor at the foot early and late in swing, where it is near zero. The sweep check (cad gait.mjs:51-54) looks for leg against leg and body, not against the ground.
- Fix: report the lowest point of each swinging leg (foot and links, from fk frames) in the middle part of the swing (say 20 to 80% of it), or the swept height of the leg over the ground plane; rename the summary field to what it is.

### F11 (low, reproduced). svgToStrokes: absolute units and percentages inside shapes are scaled wrongly

- Where: packages/robots/svg.mjs:189-190 (`len`), with `ctx.userPerMm` never set in the viewBox-plus-size branch (:238-254); :189 (every percentage taken of max(width, height)).
- Repro (scratch/robots-machines/svg.mjs): in `<svg width="100mm" height="100mm" viewBox="0 0 100 100">`, `<circle r="5mm">` comes out 18.9 mm in radius (box 31.10 to 68.90), because userPerMm stays at its 96/25.4 default instead of 1. In a 200 x 100 viewBox, `<circle cx="50%" cy="50%" r="10%">` is centred at (100, 100) instead of (100, 50), with r = 20 instead of SVG's sqrt((w²+h²)/2) x 10% = 15.8.
- Also silently accepted: `visibility="hidden"` shapes are drawn; CSS `transform` in `style` is ignored with no finding; an XML character reference in `d` (`&#32;`) breaks the path (it is warned, as `svg.path`). Inkscape and Illustrator files rarely use any of these, so the impact is small; the README's "Lengths follow the SVG rules" overstates.
- Fix: set userPerMm = sx (user units per mm) in the viewBox branch; resolve x-like percentages against the viewport width, y-like against height, others against the normalised diagonal; skip `visibility: hidden`; warn on a style transform.

### F12 (low, reproduced). User-facing numbers printed with float noise

- `cad plot arm/arm projects/arm/drawings/test.svg` prints `✓ 2 strokes reached and within 0.09999999999999999 mm of straight` (cad/lib/machine.mjs:164 computes min(0.1, 0.3 / 3); robots/toolpath.mjs:192 prints the tolerance raw).
- The machine description written for the sender (exports/arm/arm.machine.json) carries `"task": {"sheet": {"at": ["arm.near + arm.sheet_h / 2", 0, 0]}}`: an unevaluated expression where a number belongs, in a file meant for other programs.
- Refusal messages show NaN as `null` (`fk: the value for joint "shoulder" is not a number (got null)` for NaN), because they use JSON.stringify.

### F13 (medium, read). The arm and leg exist twice, 73 files, and only the streamer, sender and write-up are held equal by a test

- Where: packages/create-rulecad/machines/{arm,leg}/ (73 files) and examples/bench/projects/{arm,leg} plus examples/bench/rules/{arm,leg}.json. test/firmware.test.mjs:46-51 and packages/create-rulecad/test.mjs:237 hold arm.ino, leg.ino, send.mjs and STREAMER.md equal across all four places (good); packages/cad/test.mjs:6324 holds two leg files (thigh.js, rules/leg.json). Nothing else.
- Today every object, rule set and drawing is byte-identical (checked with cmp over every file of the template's objects and rules); the assemblies differ on purpose (`"have": true` on the bench's parts in hand, extra assemblies and objects in the bench). The next fix to one copy of, say, forearm.js or arm.json's rules will drift silently, and `npm create rulecad --machine arm` users get the stale one.
- The same 256-line sketch is kept as four files under two names (arm.ino, leg.ino) because Arduino needs the folder and file names to match.
- Fix: generate the template's machine folders from examples/bench at publish time (scripts/ already has a release step), or a test that compares every shared file by path and lists the intended differences explicitly.

### F14 (low, read). Tests pin the sketch's and sender's source text by regular expression

- test/firmware.test.mjs:86-87 match arm.ino's `?` and `!` handlers character for character; :147 matches send.mjs's two try/catch lines by a multi-line regex. A harmless reformat fails them; a behavioural change that keeps the text passes. The simulation (scripts/firmware.mjs) is the real test of the sketch, and it runs only in CI's firmware job.
- Fix: test behaviour (dryRun, a simulated `?` and `!`) rather than the source; or drop the duplicated regex tests once the simulation covers them.

### F15 (low, read). Machine docs: stale status and a step order that does not work

- docs/robots-gap-analysis.md:32-36 ("What remains") lists "A step file for a gait ... and the streamer itself grown past three" as still to do; both exist (gaitBlocks in robots 0.1.4, the Mega 2560 build of arm.ino, `cad plot leg/stand`). The "Closed out, 2026-11-09" heading reads as current.
- docs/guides/machines.md:91-94 (step 4) dry-runs `exports/arm/arm-test.steps.json`, which only step 5's `cad plot` writes; a newcomer following the guide in order gets a missing-file error. STREAMER.md "Using it" has the right order.
- Fix: date and update the gap analysis's remaining list (or mark it historical); move the dry run after `cad plot`.

## Checked and sound (no finding)

- Forward kinematics, 2R by hand: q = (30, 45) on 150 + 120 gives (160.9621, 190.9111), the closed form l1 cos q1 + l2 cos(q1 + q2). Spatial RRR (yaw z, pitch y, pitch y; 100 mm column, 200 + 150 links) at (40, -30, 50): (240.6597, 201.9375, 148.6970), equal to the hand result to 4 decimals. JSON round trip of a chain gives the same.
- Jacobian: 2R equals the textbook closed form [-l1 s1 - l2 s12, -l2 s12; l1 c1 + l2 c12, l2 c12] x pi/180 to 4 decimals; against central finite differences, max abs difference 4.6e-9 (RRR) and 1.7e-9 on a chain with a prismatic, a tilted axis, a child anchor and a follower (ratio -2, offset 7).
- Manipulability: 12727.9221 = l1 l2 |sin q2| at q2 = 45 degrees (Yoshikawa 1985).
- Two-link IK (Craig ch. 4): README's `ik(planar2R(150,120), [200, 50], { elbow: 'right' })` gives (-21.063, 81.051); hand check of the elbow side by the cross product agrees with the README's definition. Boundaries: r = l1 + l2 exactly and r = |l1 - l2| exactly are reached (ok), 0.01 mm inside the inner hole is refused "out of reach by 0.010 mm"; the origin with equal links solves. Limits: an unreachable-within-limits target reports the nearest allowed pose's miss, 70.000 mm, which I derived by hand (16900 - 12000 cos q2, minimum at q2 = 0). Limits [400, 700] wrap the angle to 698.94.
- Numeric IK (damped least squares, Wampler 1986): 200 of 200 random reachable targets solved with no start on a limited RRR, a SCARA with a Z slide and a redundant planar 4R; worst residual 9.7e-7 mm, at most 460 iterations.
- Junction speed: toolpath.mjs:245-248 is Grbl's planner formula exactly (junction_cos_theta = -dot(prev, next), v² = a δ sin(θ/2) / (1 - sin(θ/2))); the trapezoid peak p² = (2aL + e² + x²)/2 and the forward/backward passes are the standard ones; no block had accelSteps + decelSteps > major (165 blocks).
- Rounding: stepBlocks rounds absolute joint positions, not increments, so error does not accumulate; replay ends on the planned end to the step (the package's own test asserts it), README drawing replays within 0.068 mm.
- SVG: arc endpoint-to-centre conversion (SVG 1.1 F.6.5) and the radius scale-up when too small; cubic flatness bound (3/4 max control distance, derived from the Bernstein form); a flattened r = 40 circle has a worst chord sag of 0.0216 mm against the 0.05 allowed; transforms are applied to control points before flattening (exact for affine maps, including non-uniform scale); nested translate/rotate/scale composed in the right order; px, mm and Inkscape-style px viewBoxes come out in the right millimetres.
- The streamer's ramp (arm.ino:236-247), modelled in JS (scratch/robots-machines/ramp.mjs): a constant-acceleration Euler step in time; a 4000-step block 0 to 8000 to 0 at 32000 steps/s² finishes 2.7% early, reaching peak at step 997 of a planned 1000, last step at 338 steps/s; a 600 to 1500 to 600 block lands on its exit rate. Good enough for steppers.
- The README example reproduces its printed output exactly (four lines).

## References used

- J. J. Craig, Introduction to Robotics, 3rd ed.: planar two-link inverse (ch. 4), Jacobian columns z × (p - p_i) (ch. 5).
- T. Yoshikawa 1985: w = l1 l2 |sin θ2| for the planar two-link arm.
- Central finite differences as an independent second method for the Jacobian.
- W3C SVG 1.1 appendix F.6.5 (arc parameterisation), chapter 7 (units and percentages: x against width, y against height, others against sqrt((w²+h²)/2)).
- Grbl planner.c (junction deviation); constant-acceleration kinematics v² = v0² + 2as.
- Arduino core: INPUT_PULLUP semantics, delayMicroseconds, HardwareSerial 64-byte buffer; DRV8825 enable active-low (Pololu 2133).

## Strengths

- Mathematics verified against independent references in every family I checked (see "Checked and sound"); the README example reproduces exactly.
- Refusals before any maths, by code and plain sentence (`chain.limits`, `ik.target`, `strokes.points` ...), and unreachable targets are answers (ok: false, miss, reason, nearest pose) not exceptions.
- No dependencies, browser-safe, JSON-safe chains; the chain convention is the assembly placement, so chainFromMotion needs nothing re-described.
- The numeric IK (damped least squares with an active set at the limits, seeded spread, nudge off singular stalls) solved 600 of 600 reachable random targets on three chains.
- Tests derive their pinned numbers by hand in comments (gaitBlocks junction 625 steps/s, block times to 1e-6) and replay the step file through forward kinematics against the ideal shapes.
- The streamer work is unusually careful for a hobby sketch: per-character parsing, one-port step writes, measured ceilings on simulated boards, a sender that dry-runs the whole file before opening the port.
- Honest status everywhere: STREAMER.md, the guide and the gap analysis all say nothing has been built and measured.

## Coverage

- Read fully: packages/robots/{kinematics,toolpath,svg,gait,reach,robots}.mjs, README.md, CHANGELOG.md, test.mjs lines 536-778; examples/bench/projects/arm/{send.mjs,STREAMER.md,firmware/arm/arm.ino} (and confirmed byte-identical to the leg and create-rulecad copies); scripts/firmware.mjs; packages/cad/lib/{machine,gait,player}.mjs.
- Skimmed: packages/robots/test.mjs lines 1-535 (test names and a few bodies); test/firmware.test.mjs; docs/guides/machines.md (sections 4-6, legs, limits, formulas); docs/robots-gap-analysis.md (status sections); create-rulecad machine assemblies (diffed against the bench).
- Not covered: the create-rulecad index.mjs that writes the machines (only its test's equality checks); the printed parts' .js designs; cad's task.mjs accuracy budget beyond its step-resolution term; player.mjs is a lamina mechanism viewer, outside the robots domain, read but not exercised; scripts/firmware.mjs --simulate as a whole was not run (only its uno() board via my own script); no real hardware.
- Experiments: about 20 scripts and commands (README example, kinematics hand checks and hostile inputs, SVG cases, step resolution, rate validation, gaits and loads, numeric IK sweep, ramp model, avr8js simulation of the sender's line order, cad machine and cad plot on the arm and the leg stand, send.mjs dry run).

REPORT COMPLETE
