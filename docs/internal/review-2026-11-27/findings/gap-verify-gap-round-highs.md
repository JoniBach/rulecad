# Verification of the gap round's unverified highs (gap-verify-gap-round-highs)

Progress: all eight verified (F0, F1, F4, F5, G1, G3, G6, G8); summary, scores and coverage below.

Scope: gap-create-rulecad-machines.md F0, F1, F4, F5; gap-cad-frame-modules.md G1, G3, G6, G8. Each reproduced
independently in fresh scratch folders (/tmp/rulecad-review/scratch/gap-verify-gap-round-highs/ and
scratch/gap-verify-gap-round-highs/), without the earlier reviewers' scripts.

## Verdicts (filled in as found)

| Finding | Verdict | Severity here | Tracked by an open issue or PR |
|---|---|---|---|
| F0 `npm create rulecad x --machine arm` loses the flags | confirmed (and the suggested env-var fallback refuted) | high | no |
| F1 refused --sheet/--robot leaves a half-made folder | confirmed | medium (lowered from high) | no |
| F4 machine workspace lacks manifold-3d, first check fails | confirmed | high | no |
| F5 first assembly check passes 1.5 GB | confirmed as measured; crash not shown | medium (lowered from high) | no |
| G1 belt.tension's F/2 split | confirmed, hand-worked a·b/(a+b) | high | no |
| G3 a printed beam's sag leaves creep out | confirmed | high (close to medium) | no |
| G6 join.drop ignores frame.supports | confirmed, and the write-back poisons rules/joins.json | high | no |
| G8 printed what-if buckles at Euler K = 1 | confirmed | high | no |

Open issues on 27 Nov: 18, all "measured" bench items or roadmap trackers (#25 ... #276); open pull requests: 0.
None of the eight is tracked.

## Assessment

All eight of the gap round's highs reproduce from scratch, in fresh folders and with new scripts. Six stay high;
two (F1, F5) are real but lower: F1's refusal names its way out, and F5's check does finish on an 8 GB machine (the
26 Nov test log: 228 s for the arm), so it is a memory and patience problem, not a dead end. One suggestion in the
earlier report is wrong: npm does not pass `--machine arm` on as `npm_config_machine=arm` but as
`npm_config_machine=true` with `arm` left as a bare word, so a fix must read the bare words too.

What the eight have in common is that each check or command is right in its own frame and wrong where it meets
the next thing: the scaffolder is tested by running index.mjs, never through npm and a clean install (F0, F4); the
belt has a two-spring model for stretch and a different, half-and-half one for tension (G1); creep is applied to the
beam you might print but not the one you did (G3); the Euler rule's own text says sway is left to the whole-frame
solve, which the printed what-if never runs (G8); join.drop reads joins but not supports (G6). Each fix is small
(S effort) because the right machinery already exists next door. The engineering formulas themselves check out
against hand figures every time; the faults are in which case a formula is applied to.

### V-F0: CONFIRMED, high. `npm create rulecad x --machine arm` never passes the flag to index.mjs
- Repro (npm 11.19.0, Node 24.21, published create-rulecad 0.3.28, /tmp/rulecad-review/scratch/gap-verify-gap-round-highs):
  `npm create rulecad@0.3.28 x --machine arm --no-install` -> exit 0, npm prints `npm warn Unknown env config "machine"`,
  runs npm install anyway (19 packages, `--no-install` also lost), prints `npx cad check home/soap-tray`; `x/projects`
  holds only `home`. `npm create rulecad@0.3.28 y -- --machine arm --no-install` -> npm echoes
  `'create-rulecad' y --machine arm --no-install`, makes `projects/arm` (A5, upper 160, forearm 115), installs nothing.
- New detail (a probe initializer, create-probe/p.mjs, printing its argv and env, run the way npm create runs it):
  `npm exec --package=./create-probe create-probe x --machine arm --sheet a4 --no-install` gives the initializer
  argv `["x","arm","a4"]` and env `npm_config_machine="true"`, `npm_config_sheet="true"`, `npm_config_install=""`.
  So npm treats unknown flags as booleans and passes their values on as bare words. The earlier report's
  "belt and braces" fix (read `npm_config_machine`) would not work on its own: the variable holds `true`, not `arm`.
  A recovery that does work: when `npm_config_machine === 'true'` and there are extra bare words, take the word after
  the folder as the machine (and say so), or refuse with "put -- before the options". index.mjs:24 takes the first
  bare word as the folder and drops the rest without a word, so today `arm` disappears.
- Places that print the command without `--` (counted below in V-F0 count).
- Tracking: no open issue or PR (18 open issues, all "measured" or roadmap items; 0 open PRs).
- Count: 11 user-facing places print `npm create rulecad <folder> --<option>` with no `--` (packages/create-rulecad/README.md:21, :37;
  docs/guides/machines.md:12; docs/guides/building-frames.md:25; docs/fixings-and-frames.md:481, :490;
  packages/cad/AGENTS.md:214, :288 and the same two lines in packages/create-rulecad/template/AGENTS.md; packages/cad/EXAMPLES.md:6175),
  plus two in design notes (docs/robots-gap-analysis.md:23, :384). `grep` for `npm create rulecad ... -- --` finds 0 places that
  have it right. test/fresh-install.sh:17 runs `node .../create-rulecad/index.mjs project --no-install`, never `npm create`.

### V-F1: CONFIRMED as a bug, severity lowered to medium. A refused --sheet / --robot leaves a half-made folder that blocks the retry
- Repro (repo index.mjs, identical to the published 0.3.28): `node index.mjs f1 --no-install --machine arm --sheet a3` prints
  `made f1: a soap tray ...` then `--sheet is a6, a5, a4 (got "a3" ...)`, exit 1, and leaves 49 files. The retry
  `node index.mjs f1 --no-install --machine arm --sheet a4` -> `... f1 isn't empty: name a new folder`, exit 1.
  `--machine leg --robot -2` leaves 52 files. `--machine frame --size 9999x1x1` writes nothing (the frame's values are
  checked at index.mjs:46-60, before the non-empty check at :61 and the copy at :64).
- Cause: index.mjs:64 copies the template and :102 the machine, before the checks at :104, :112, :113.
- Why medium, not high: the refusal names the way out ("name a new folder"), so it is not a dead end; the cost is a
  stray folder that looks like a working workspace. And on the documented `npm create` path (V-F0) these values never
  reach the script, so nobody meets this until F0 is fixed. Fix as the earlier report says (check before writing).
- Tracking: none.

### V-F4: CONFIRMED, high. The printed first command of an arm or leg workspace fails: manifold-3d is not installed
- Repro: `npm create rulecad@0.3.28 y -- --machine arm --no-install`, `cd y && npm install` (npm now serves
  @rulecad/cad 0.7.97), `npx cad check arm/arm` -> exit 1 after 2 s, 247 MB:
  `the manifold engine needs manifold-3d: npm install manifold-3d (in the workspace) (projects/arm/objects/base.js)`.
- Cause: index.mjs:77 writes the same two dependencies (`@rulecad/cad`, `@jscad/modeling`) for every machine;
  10 of the arm's 14 object files and 13 of the leg's 16 set `"engine": "manifold"`; the frame machine has none.
  Neither the template README nor the create-rulecad README mentions manifold-3d (grep: 0 hits).
- The message names its fix, so the cost is one extra command, but it is the first thing every machine user sees.
- Tracking: none.

### V-F5: CONFIRMED as measured, severity medium (not shown to be a crash). The arm's first assembly check passes 1.5 GB in one process within 11 to 33 s
- Repro (y workspace above plus `npm install manifold-3d`, 3.5.5): `bin/memrun.sh 1500 170 npx cad check arm/arm`
  (samples the process tree's RSS every 0.5 s and kills it over the limit). Cold: killed at 1,587 MB after 33 s,
  output only the assembly's title line. Warm (parts cached), twice: killed at 1,582 MB after 30 s and at 1,568 MB
  after 13 s. Per-second `ps` in the last run: the single `node .../.bin/cad` process grows 259, 507, ..., 740, 801,
  1,133, 1,460 MB at t = 2 to 11 s; no design child process over 100 MB. One part alone, `npx cad check arm/base`:
  7 s, 335 MB, exit 0.
- What is not shown: that it runs out of memory on a normal laptop. The 26 Nov local test run on this 8 GB machine
  passed "--machine arm ... checks clean" in 228 s and "--machine leg: the stand checks" in 1,115 s, so the check does
  finish when it is not capped. It is a problem for a small container or cloud agent (1 to 2 GB) and a long silence
  for everyone, not a dead end on an 8 GB laptop. Hence medium rather than high.
- Tracking: none (the cause is the performance unit's subject).

### V-G1: CONFIRMED, high. belt.tension splits the push F/2 to each span; by the layout's own two-spring model the short span takes up to 0.92 F, and the check passes a belt that goes below its least static tension
- Reference, worked by hand: the belt is a closed loop of fixed length round a fixed path (a + b is the same at every
  carriage position: 761.2 mm in all three samples below), so the stretches cancel: dT_a·a + dT_b·b = 0, and the
  clamp needs dT_a - dT_b = F. Hence dT_a = F·b/(a+b), dT_b = -F·a/(a+b). This holds whether the motor holds the
  pulley or drives it (pulley inertia and the 20 mm on the pulley's wrap ignored), and it is the same spring model the
  kit uses for belt.stretch (guides.mjs:453, a·b/(a+b)). F/2 is right only at a = b, which this layout never reaches:
  b includes the idler's wrap and the whole return run (packages/frames/belts.mjs:391).
- Repro (own script scratch/gap-verify-gap-round-highs/g1split.mjs, calling @rulecad/frames railModel and beltLayout
  with the bench axis's figures; it reproduces the kit's path 810.296 mm and span 184.517 mm exactly:
  314.3 x 446.9 / 761.2 = 184.5). For examples/bench/projects/axes/assemblies/x-belt.json: carriage at 52.9 mm,
  a = 60.0, b = 701.1, span a takes 0.921 F; at 180 mm 0.754 F; at 307.1 mm 0.587 F. Even at the far end, the short
  span takes more than half.
- Seeded false pass: a copy of x-belt.json with `"accel": 12000` and the load at 1.5 kg (x-fast15.json, in the
  scratch bench): `cad check axes/x-fast15` -> `✓ g2: each span at 25 N ...; pushing 1559 g at 12000 mm/s² takes
  18.7 N, so the spans run from 15.65 to 34.35 N, within gt2-belt-6's 9.3 N least static`. By the split, near the
  pulley the span drops to 25 - 0.921 x 18.7 = 7.78 N (under 9.3) and rises to 42.2 N. With the default 25 N tension,
  any push from 17.0 N to 31.4 N passes wrongly on this axis (the earlier report gave 18 to 31.4 N for its own layout).
- Deliberate? Partly: it is a stated convention, not an accident. packages/frames/README.md:1501 gives
  `T ∓ (m g cos θ + m a) / 2` as the formula and packages/cad/test.mjs:4673 pins it ("25 ∓ (W + push) / 2"). Neither
  gives a reason or says it is a simplification, and the test checks the code against the same formula. So the
  convention is documented but wrong for this layout.
- Fix: take the worst of F·b/(a+b) over L.samples (the layout already walks them for belt.stretch) and say where the
  carriage is; correct the README formula; test at a travel end against a hand figure.
- Tracking: none.

### V-G3: CONFIRMED, high (kept, but the closest call of the eight). A beam that is printed gets no creep sag; the same beam only tried printed does
- Read: packages/cad/lib/framecheck.mjs has no `creep` at all (grep: 0 hits); frame.deflection solves printed beams at
  their short-term modulus. couponChecks (frameprint.mjs:244) calls `beamCreep(b.m, { stress })` only, though
  beamCreep (packages/frames/printing.mjs:361-372) takes `sag` and `limit` and fails a sag that creeps past its limit
  (`long = o.sag / c.modulus`). The what-if, evaluate() (frameprint.mjs:111-124), solves again at
  PRINTED_DEFAULTS.creep_modulus = 0.5 and holds "its sag as it creeps" to the limits.
- Repro (own assemblies in scratch/gap-verify-gap-round-highs/bench/projects/vg): shelf.json, a 150 mm
  `profile-2020-printed` beam in PLA, `"printed": true`, fixed at x1.a, 3 kg at x1.top@75:
  `✓ x1 at x1.top@75 sags 0.206 mm ... against 0.417 mm` and `✓ x1: a sustained 3.11 MPa against the 5.85 MPa ...
  1.88 times under it`, nothing about creep sag. The same with `"printed": "pla"` added to frame (shelfp.json):
  `x1 needs pla: ... it misses by 1.96 times on its sag as it creeps ... 1.03 mm at x1 along its length`. So the kit
  tells the user who has printed the beam a figure half what it predicts for the same beam months later. (The earlier
  reviewer's 4 kg case gives a flip at the load point too: 0.273 short-term passes, 0.55 after creep is over 0.417.)
- Deliberate? Not stated anywhere. packages/cad/README.md:917-920 says a printed beam in the frame is held to its
  strength and to the creep stress limit; it does not say its sag leaves creep out. The test at test.mjs:5762 covers the
  what-if's creep sag only. It reads as an omission: the machinery (beamCreep's sag option) is there and unused.
- Why still high: a printed shelf or arm under a standing load is exactly the printed-beam use, and the sag the
  agent is told to report (AGENTS.md, "the sag frame.deflection gives") is the short-term one. Against that, creep
  stress is checked, and creep_modulus is an estimate; an owner could fairly call this medium.
- Side observation (outside scope, the earlier G4): in the same shelf, beam.printable says "As drawn, unprinted, the
  frame already misses 0.515 mm at x1 along its length (against 0.417 mm) (frame.deflection says so)", while
  frame.deflection passes at 0.206 mm and reports nothing along the length: a printed cantilever whose tip is past
  its own limit passes frame.deflection.
- Tracking: none.

### V-G8: CONFIRMED, high. beam.printable's buckling margin is Euler pinned-pinned (K = 1) for every beam, and no whole-frame solve stands behind it for the printed what-if
- Read: frameprint.mjs:136 `Pcr = π² E I / L²`, :138 `buckling: Pcr / compression / margin`. evaluate() runs statics
  and modes on the swapped model but never the frame's buckling solve.
- Deliberate for the drawn frame, not for the what-if: framecheck.mjs:50 (FRAME_CHECK.euler) says K = 1 "rests on its
  ends being held from moving sideways ... A post of a frame free to sway ... buckles sooner, at an effective length
  factor of 2 or more: that is left to the whole frame's own buckling factor, frame.buckling's second finding", and
  test.mjs:5150-5153 pins that wording. The printed what-if has no such second finding, so the reasoning does not
  carry over.
- Repro (own post.json in the scratch bench: a 400 mm 2020-misumi-hfs5 post, fixed at its foot, 30 kg at its top,
  `"printed": "pla"`): `✓ z1 can be printed in PLA ... 2.13 on buckling (294.7 N against Euler's 1257 N, twice wanted)`.
  Fixed-free column (Euler case, K = 2; Timoshenko and Gere, Theory of Elastic Stability, section 2.1; Roark 7th ed.,
  table 15.1): 1257 / 4 = 314 N, so the load is 294.7 / 314 = 0.94 of the buckling load and the true margin against the
  2 wanted is 0.53. The aluminium post in the same run: per-beam `32026 N it buckles at with both ends pinned`, and the
  whole-frame line `buckles first at 27.2 times its load` = 32026 / 4 / 295.2 = 27.1, so the kit's own solver gets
  K = 2 where it is run.
- Fix: run the frame's buckling solve on `swapped(fm.model, cands)` and take its factor; or take K = 2 for a beam whose
  end is not held sideways. Tracking: none.

### V-G6: CONFIRMED, high. join.drop takes a beam for a cantilever whenever no other join holds it, ignoring frame.supports; following its prompt writes a wrong, "measured" join spring for the whole workspace
- Read: packages/cad/lib/joins.mjs:222-223, the only test is `s.joins.some((x) => x !== j && x.items.includes(id))`;
  frame.supports, fastens and fits on the beam are not looked at. The prediction is d = F L³/(3EI) + F L²/k, the
  joint-rig cantilever (joins.mjs:213-217).
- Repro (own propped.json in the scratch bench): x1, 400 mm 2020, fixed at both ends; y1, 300 mm, blind-joined at
  `x1.back@200`; 2 kg at `y1.top@150`; `"frame": { "supports": { ..., "y1.b": "pinned" } }`. `cad check vg/propped`:
  `· blind join of y1.a to x1.back@200: y1 hangs from it alone ... drops it 0.337 mm: 0.042 mm the beam's own bending
  ... and 0.294 mm the join turning ... Measure it with a dial indicator and write it back`, and in the same run
  `✓ y1 at y1.top@150 sags 0.0276 mm, with the joins' springs`. The prompt is 12 times the frame's own figure.
  `cad measured vg/propped y1.drop=0.028` (what a dial would read if the frame solve is right) is refused: `0.028 mm
  is no more than the 0.042 mm the beam bends by itself ... the join would be stiffer than solid metal: read the drop
  again`. `y1.drop=0.06` is taken: `joins.blind_bending: measured 25220000 N mm/rad, predicted 1500000 (estimate),
  ratio 16.8133`, written to the workspace's rules/joins.json as `measured`, so every blind join in every assembly of
  the workspace now uses a spring 17 times stiffer, with the word "measured" on it.
- Deliberate? No: the docblock says "held by one join at one end and by nothing else", and the code checks only the
  first half. AGENTS.md tells agents a join.drop is "a prediction ... to measure and write back with cad measured",
  so an agent will follow it.
- Fix: skip join.drop where the beam has a support, fasten, fit or item holding it besides the join; test that a
  propped arm gets none. Tracking: none (issue 264, the joint rig, is the measurement this would poison).


## Scores

| Dimension | Score | Why |
|---|---|---|
| Accuracy of the gap round's high findings | 5 | All eight reproduce with independent scripts; two severities were a step high and one suggested fix was wrong. |
| Advertised machine path for a stranger | 1 | The documented command makes a soap tray; with `--` the first check fails for want of manifold-3d. |
| Consistency of the frame checks' engineering models | 2 | Belt, creep, buckling and drop each use a simpler model than one the kit already has next door. |
| Correctness of the formulas themselves | 4 | Path, span, Euler, creep and drop figures all match hand calculations; the faults are in where they are applied. |
| Tests guarding these paths | 2 | The belt test pins F/2 against itself; no test goes through npm create or a stranger's install; no propped-arm or fixed-free printed post. |

## Strengths

- The belt layout is exact: an independent call of @rulecad/frames beltLayout gives the kit's 810.296 mm path and 184.517 mm span, and a + b stays 761.2 mm at every carriage position as it should.
- The Euler rule documents its own assumption (framecheck.mjs:50) and the whole-frame solver gets the fixed-free post right (27.2 against 27.1 by hand).
- cad measured refuses a physically impossible reading with a reason ("stiffer than solid metal") rather than storing it.
- The manifold-3d error names its fix in one line; the frame machine checks every value before writing a file.
- Every finding carries its numbers and rule names, so each of these faults could be checked by hand from the output alone.

## References

- Belt spans: two springs k/a and k/b in parallel at the clamp, closed loop of fixed length: dT_a = F·b/(a+b) (worked here from first principles; the same model as the kit's belt.stretch).
- Column buckling, fixed-free: P = π²EI/(2L)² (Timoshenko and Gere, Theory of Elastic Stability, 2.1; Roark 7th ed., table 15.1).
- Cantilever tip: F L³/(3EI) (Roark table 8.1 case 1a), with the join's F L²/k, as joins.mjs:213-217.
- npm 11 initializer arguments: observed with a probe initializer (argv and env printed), not from documentation alone.

## Coverage

- Read fully: packages/create-rulecad/index.mjs; packages/cad/lib/frameprint.mjs; packages/cad/lib/guides.mjs:380-454; packages/frames/belts.mjs:322-394; packages/cad/lib/joins.mjs:200-263; packages/frames/printing.mjs:351-375; the two earlier reports' F0-F12 and G1, G3, G6, G8.
- Skimmed: framecheck.mjs by grep (creep, printed, euler); packages/cad/test.mjs:4665-4680 and the Euler tests at 5110-5153; README sections on printed beams and belts; AGENTS.md lines on join.drop and printed beams.
- Not covered: framesize.mjs (no creep or printable path found by grep, not read); the leg's first check (only the arm's measured here; the leg's design is the same per the earlier report); an uncapped peak for F5; Windows; whether other create-* style docs elsewhere print the flag form.
- Experiments: 24 commands: 2 npm create runs and a probe initializer; 4 index.mjs refusals; a clean install and 4 capped checks with memory sampling; 1 per-part check; 1 layout script and 3 belt checks; 4 frame assemblies checked; 2 cad measured write-backs.

REPORT COMPLETE
