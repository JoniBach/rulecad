# gap-ci-guard-scripts: the dimension and fixings-inventory guards

Progress: complete. All files in scope finished. Builds on tests-ci.md F5 (the dimensions job times out and shows green).

## Findings (being written as found)

### G1 (high, reproduced from Actions logs) The dimensions job has not measured one object of the commit under test on any of the last 14 main runs: it times out while still building the *base* commit, writes no table, and shows green

- Evidence: for the 14 most recent completed `test` runs on main (46006256847 at 14b7cca back to 45720212960 at 101dd66), `gh run view <run> --log --job <dimensions job>` shows, every time, `building 163 of 163 objects at <base>` (161 before 3993b16), the last progress line `115..120 of 163 built at <base>`, then `##[error]The action 'Run node scripts/dimension-diff.mjs <base> HEAD --md --jobs 1 >> "$GITHUB_STEP_SUMMARY"' has timed out after 25 minutes.` No run printed `building ... at HEAD`. Script: `/tmp/rulecad-review/scratch/gap-ci-guard-scripts/` (d-<run>.log files; loop in the report's repro below).
- Why: `measuresAt(from)` runs to completion before `measuresAt(to)` starts (scripts/dimension-diff.mjs:253). Almost every main commit touches `packages/`, which changes the kit key of every object (line 68, 75), so the restored cache (keyed by content) holds nothing for the base: the previous run never reached what is now the base, because it too timed out on *its* base. The cache therefore never helps on main: a fixed point of 0 objects at HEAD. The table is printed only after both sides are done (lines 254-257), so a timeout leaves `$GITHUB_STEP_SUMMARY` empty, not partial (tests-ci.md F5 called it "incomplete"; it is absent).
- `continue-on-error: true` on the step (test.yml:118-119) and the job (test.yml:94), deliberate per the comment at test.yml:87-90 ("this job never fails the run") and test.yml:109 ("a run that outlasts its time is green, and saves what it built").
- Impact: the only CI step that compares drawn geometry between commits has produced no comparison on main in at least 14 runs (about 6 runner-hours); nobody sees an empty summary as a warning.
- Fix: build the two sides interleaved per object (base then head for object 1, ...), so a timeout leaves a partial table of compared objects; print the table incrementally or in a `finally`/SIGTERM handler; print "N of M compared" and emit `::warning::` when N < M. On main, compare HEAD with the cache from the previous main run's HEAD side (build HEAD first; the base is usually already cached as the last run's HEAD once HEAD is built first).
- Also on pull requests: the 4 most recent completed `pull_request` runs (45978059483, 45861482509, 45847046767, 45841040678) are the same: `building 163 of 163 objects at <base>`, last `117..118 of 163`, timed out. Older main runs sampled (45509721136 24 Nov, 45379515323, 45218228569 23 Nov): the same at 151-159 objects. 44741857098 (20 Nov) lost its runner ("shutdown signal") at 101 of 140. The only sampled run that finished, 45012269471 (22 Nov), finished in 2 s because nothing in scope differed. Runs before about 17 Nov have no `dimensions` job. So in every sampled run since the job was added, no commit that changed `packages/` or `examples/` has had its geometry measured.

### G2 (high, reproduced) dimension-diff measures a part by its volume and bounding-box size only: moving holes inside a part, or moving a part, is reported "rebuilt alike"

- Evidence: scripts/dimension-diff.mjs:83-91 `measure()` keeps each own variable's value, each part's `volume` and bounding-box `size` (extent, not position), and v.fixings records' numeric values (`hole.drawn: {diameter, nominal, comp, count}`: no position, no depth). compare() (lines 222-243) compares only those.
- Repro 1 (real build): in a scratch git copy of the repo (`git archive HEAD | tar -x`, node_modules linked), in `packages/create-rulecad/template/projects/home/objects/box.js` change the pilots' `at: [x, y, v.height]` to `at: [x + 1, y + 1, v.height]` (all four screw pilots move 1 mm diagonally, so the lid's screws no longer line up), commit, then `node scripts/dimension-diff.mjs HEAD~1 HEAD --only template/home --jobs 1 --fail` prints `3 objects at HEAD~1, 3 at HEAD: 0 built from the same files, 3 rebuilt alike, 0 differ (6 built, 2.8 s)` and exits 0. Both builds: `{"body":{"volume":12650.44,"size":[60,40,20]}}` and identical fixings lines (also via scratch/gap-ci-guard-scripts/m.mjs, which builds two objects and runs measure/compare: `rows: [] same: 1`).
- Repro 2 (synthetic): a tetrahedron translated 5 mm: measure gives `{"volume":0.17,"size":[1,1,1]}` both times (scratch/gap-ci-guard-scripts/cmp.mjs).
- Positive control: replacing the v.fixings pilots with a hand-typed `cylinder({ radius: 1.45 ...})` IS shown (volume 12650.44 -> 12655.35 and the two `v.fixings drew ... (no longer)` rows; with `--fail` exit 1).
- Impact: the header's own words, "each hole and seat v.fixings drew that differs", promise more than is measured. The drift most likely to cost a print (holes or bosses moving so mating parts stop lining up) is exactly what volume and extent cannot see. Assemblies (38 files in projects/*/assemblies/) and problems (6) are not measured at all, so a part's placement in an assembly is not compared either.
- Fix: add cheap position-sensitive measures: each part's bounding box min corner (not just size), its centroid and second moments (sum of x, y, z and x², xy... over the signed tetra volumes: a few lines next to volumeOf), and for v.fixings records the `at` positions, axis and depth. Measure each assembly's placed parts' boxes too.
- Also: non-numeric v.fixings values are dropped (line 90), so `hole.printable {"into":"-z"}` flipping direction, or a hole moving to another thread set with the same diameter (`refs.thread`, `refs.set`), is not compared. Checked by dumping `build(locate('home/box')).fixings` (scratch/gap-ci-guard-scripts/f.mjs).

### G3 (medium, reproduced) docs/fixings-and-frames.md:216-217 says "The pull request carries the table. An empty table is the normal case": with G1, a pull request carries no table at all, which reads as the normal case

- Evidence: the doc lines quoted; the script writes the table only at the very end (scripts/dimension-diff.mjs:254-257) and the step's output goes only to `$GITHUB_STEP_SUMMARY` (test.yml:118), so a timed-out run leaves the summary empty and the job green (G1). docs/fixings-and-frames.md:630-631 also names "the inventory test and the dimension diff" as "what keep that [migration churn] from changing any print".
- Impact: a reviewer who has read the plan trusts a silence that means "not measured".
- Fix: G1's fix (a partial table and an explicit "N of M compared" line, a `::warning::` on timeout); reword the doc to say what is measured (G2) and that the table is advisory.

### G4 (medium, reproduced) fixings-inventory only reads variables in objects' .json and JSON blocks in documents: a screw size typed in a design's code, in a helper .js, in a workspace rule set, or inside an expression passes the guard

Seeded in a scratch copy of the repo (`git archive HEAD | tar -x -C copy; git init; commit`; baseline `node --test test/fixings-inventory.test.mjs`: pass 4, fail 0, 0.9 s), each seed applied alone to `packages/create-rulecad/template/projects/home/objects/box.json/.js` with the v.fixings pilot replaced by a cylinder, then the test file run:

| Seed | Test file result |
|---|---|
| A: variable `pilot_d` 2.5, rule "Pilot for the lid's screws" | fail 3 (caught, `typed`) |
| F: 3.4, rule "For the M3 screw" | fail 3 (caught, `named`) |
| J: `import m3 from '@rulecad/rules/m3.json'` in packages/shapes/screws.mjs | fail 3 (caught, `table`) |
| B: 2.5, rule "The hole the lid's screw cuts its thread in" (no word from HOLE_WORDS) | fail 0 |
| C: value `"2.4 + x1c.hole_comp"`, rule "Pilot for the lid's screws" (a typed figure inside an expression: `typed` needs a number, line 44) | fail 0 |
| E: 3.4, rule "Hole for an M3x8 cap screw" (THREAD's `\bM3\b` fails before `x`; "hole for" is no hole word) | fail 0 |
| G: `cylinder({ radius: 1.25, ... })` typed in box.js, no variable | fail 0 |
| H: `export const M3 = { clearance: 3.4, pilot: 2.5, head: 5.5 }` in packages/shapes/screws.mjs | fail 0 |
| I: `createRequire(import.meta.url)('@rulecad/rules/m3.json')` in packages/shapes | fail 0 |

- Not scanned at all (scripts/fixings-inventory.mjs:119-133): workspace rule sets (`examples/*/rules/*.json`), objects' own `rules` (line 125 passes only `variables`), helper `.js` modules in projects (e.g. shoulder-pip-parts.js), any `.js` under packages, and any typed number in code. `kindOf({ value: 3.4, rule: 'Bolt hole' })` is null too.
- Today's tree is clean: grepping every tracked `examples/**/*.js` and template/machine `.js` for literal radii/diameters and for 2.9/3.4/2.5/3.2/1.45 next to hole words finds none (only bearingSeat calls fed from variables). So this is a guard gap for the future, not a present defect; docs/fixings-and-frames.md:71-72 "the inventory counts none: every hole comes from v.fixings" claims more than the inventory can see.
- Impact: the guard's purpose (script header: "so a new design can't quietly type a screw's hole again") is met only for one style of typing; an agent or JS developer writing `cylinder({ radius: 1.45 })` is not stopped.
- Fix: add a `code` kind: in object .js and helper .js under projects/ and packages/*/ (not rules, fixings), flag numeric literals 1.4-13 passed as `radius`/`diameter`/`d`/`r` to cylinder/circle-like calls or near hole words, with DELIBERATE entries for the bought-part pictures; scan workspace rule sets and objects' `rules`; let `typed` also match a number at the start of an expression string; make THREAD accept `M3x8` (`\bM3(?=\b|x\d)`).

### G5 (medium, reproduced) Any mention of "v.fixings" anywhere in an object's .js, a comment included, exempts the whole object's variables from the inventory

- Evidence: scripts/fixings-inventory.mjs:78 `usesFixings = (js) => /\bv\.fixings\b/.test(js)` and line 123 `if (js && usesFixings(js)) continue;`. Seed D: replace box.js's v.fixings pilot with a cylinder sized from a new variable `pilot_d` 2.5 "Pilot for the lid's screws" (which seed A shows is counted), keeping the file's header comment ("The pilots come from v.fixings"): `node --test test/fixings-inventory.test.mjs` passes 4 of 4. 74 of 163 objects are exempted this way today; in 9 of them (fixings-coupon, holds-coupon, pip, shoulder-pip*, shoulder-housing...) the word appears only in comments or via `v.fixings` passed to helpers, which is legitimate, so a stricter test needs care.
- Impact: an object that uses v.fixings for one hole can type every other screw size by hand unseen; so can any file that copies the template's header comment.
- Fix: never skip a whole object; count each variable on its own merits (a variable that is fed into a v.fixings call is not typed by construction), or strip comments before testing and keep the skip only for variables the code passes to v.fixings.

### G6 (medium, reproduced) Where the time goes: about 155 of 163 objects build in about 4 minutes; a handful of cold optimisations and lamina stages take the rest, and their shared cache misses whenever fea, topopt or flexures change

- Evidence (timestamps of the progress lines in the dimensions logs): run 46006256847: 56 objects at 41 s, 90 at 2.7 min, then 90 to 92 (examples/bench/launcher/flat, frame: lamina staged physics) 12 min, 92 to 115 in 47 s, 115 to 117 7 min, killed at 117 (examples/bench/showcase/* topology optimisations next). Run 45977886335: 92 at 1.1 min, 117 at 6.2 min, then 118, 119, 120 at 5.8, 8.5 and 3.4 min each (showcase bin, guitar, tree). Objects ordered by `objectsOf` / workspace (indices 90-93: launcher flat, frame, inline, magazine; 116-119: showcase bin, guitar, tree, twist). The densities key (packages/cad/lib/optimise.mjs:340, 348) includes the whole of `@rulecad/fea`'s source, so one edit there (d9d07f7 to e71ed25 touched packages/fea/frame-cases.mjs) makes every showcase optimisation cold again.
- Impact: 25 minutes cannot hold even one side when the kit's solvers change; the 155 cheap objects that would show most regressions are not reported because the report waits for the 8 expensive ones (G1).
- Fix: order the queue cheapest first (keep each object's last build time in the cache) and stream rows as both sides of an object are known; give the slow objects (`launcher/*`, `showcase/*`) their own nightly job or a `--skip` list on pull requests, reporting them as "not measured on PRs".

### G7 (medium, reproduced) Objects that fail or are stopped for memory at both commits vanish from the report, and the header's counts do not add up

- Evidence: compare() line 229: `if (x.error || y.error) { if (x.error !== y.error) add(...); continue; }` skips `alike++` (line 240) and adds no row when both errors match. scratch/gap-ci-guard-scripts/cmp.mjs with three objects (one "not measured: its build passed 8192 MB" at both, one failing with the same error at both, one fine): `rows 0 same 1 unchanged 0` so the header reads "3 objects ...: 0 built from the same files, 1 rebuilt alike, 0 differ".
- Impact: an object too big to measure, or broken at both commits, is silently unmeasured; together with G1 this is how a reader could believe a table covers every object.
- Fix: count and list them: "2 not compared: 1 not measured at either commit (memory), 1 fails at both (message)".

### G8 (medium, read) The dimension guard can never fail a run: CI never passes --fail, the step and the job are both continue-on-error, and no later step reads the step's outcome

- Evidence: test.yml:94 (job `continue-on-error: true`), 118-119 (step `timeout-minutes: 25`, `continue-on-error: true`), the command at 118 has no `--fail` (scripts/dimension-diff.mjs:11 documents `--fail` "a step that must move nothing", line 258). The step's conclusion in run 46006256847 is `success` (`gh api .../runs/46006256847/jobs`) though it timed out. The deliberate design is stated at test.yml:87-90. The `dimension-guards` job (test.yml:26-37, 23 s in that run) runs only the two unit-test files, which never compare two real commits' builds (G9).
- Impact: a pull request that moves every example part's size passes every check; only a reader of the summary would see it, and the summary is empty (G1).
- Fix: keep the table advisory but make failure modes loud: a final step `if: steps.diff.outcome != 'success'` that emits `::warning::dimension diff did not finish (N of M compared)`; optionally `--fail` for PRs labelled as refactors ("a step that must move nothing", which is how the fixings migration was meant to use it).

### G9 (medium, reproduced) The guards' own tests never run a real two-commit diff, the CLI, --md or --fail; one inventory test is vacuous since the record reached zero

- Evidence: `node --test test/dimension-diff.test.mjs` (6 pass, 5.1 s) and `node --test test/fixings-inventory.test.mjs` (4 pass, 0.9 s), both at e71ed25. test/dimension-diff.test.mjs:32-44 tests compare() on hand-made measure objects only; :60-91 build the template's box and lid only to test worker restarts and the memory limit; nothing builds an object at two different trees and compares (which is how G2 went unnoticed), nothing runs the script's main (lines 245-259: argument parsing, the unknown-commit exit 0 at line 250, the header, `--md`, `--fail`). test/fixings-inventory.test.mjs:19-28 asserts counts `<= 116`, `<= 54`, `<= 66`, `<= 4` against a record whose every count is 0 (test/fixings-inventory.json): always true, and its title ("counts what 2026-11-14 counted: 116 named in 54 objects") describes a state that no longer exists. The positive seeding tests (:30-46, :48-70) are good: they add a typed pilot by an injected `read` and assert the exact place and kind that rose.
- Seeded regressions run against the two files: moved pilots (G2): both files pass; a hand-typed pilot variable (seed A): fixings-inventory fails 3 of 4 (good); a typed radius in code (seed G): both pass.
- Fix: one test that builds `template/home/box` from two in-memory trees differing by a moved pilot and by a resized one, asserting a row each (after G2's position measures); one CLI test with `--only template/home/box --fail`; replace the vacuous test with "the record is all zeros and DELIBERATE is the only exemption".

### G10 (low, read) Both scripts are written as very long one-line statements, which makes the guards hard to review

- Evidence: `awk` over the files: dimension-diff.mjs 259 lines, 30 over 160 characters, 9 over 250, longest 310 (line 141: a tar of a git archive with a filtered scope in one expression; line 173: the worker protocol parser; line 203: the queue runner). fixings-inventory.mjs 182 lines, 25 over 160, 9 over 250, longest 423 (line 125: classification, exemption and record in one statement).
- Impact: nobody had read these guards (the brief's premise); G1, G2 and G5 are each one line that a reviewer skims.
- Fix: break the worker protocol, the queue and the classification into named functions with one statement per line; the comments are already good enough to become their docstrings.

### G11 (medium, read) Both commits are built with the checkout's one node_modules, so a dependency upgrade (a JSCAD or manifold release) can never show as a difference

- Evidence: scripts/dimension-diff.mjs:17 ("using this checkout's installed dependencies") and :143-150 (`node_modules` of ROOT linked into every commit's copy, packages' own node_modules too). `package-lock.json` is in the kit key (line 61), so every object is rebuilt, but both sides use the same kernel and so come out "rebuilt alike".
- Impact: a kernel upgrade is one of the likeliest sources of silent geometry drift between releases, and the table would report it as nothing.
- Fix: when package-lock.json differs between the commits, `npm ci` the base's lock into its copy (cached by the lock's hash), or say in the header "dependencies differ: both sides built with HEAD's".

### G12 (low, read) Materialised copies under the system temp folder are never removed

- Evidence: scripts/dimension-diff.mjs:116, 136-154: one folder per tree hash under `os.tmpdir()/rulecad-dimension-diff`, never deleted. On this machine after the unit tests and two small diffs: 8 copies, 62 MB, 1,776 symlinks (some may be other reviewers' runs; left in place).
- Fix: remove copies older than a day at start, or a `--clean` flag.

## Assessment

The two guards are well conceived and carefully engineered in their mechanics, but they do much less for the owner than the workflow and the fixings plan say. fixings-inventory is a genuine, fast (0.9 s) ratchet that fails the run; it reached zero on main and names what is added, but it only sees variables in object .json files and document blocks, so a screw size typed in code, in a helper, in a rule set, inside an expression, or in any object whose .js merely mentions "v.fixings" passes (G4, G5). dimension-diff covers every one of the 163 example objects and its content-addressed cache and memory watchdog are well tested, but it measures a part by volume and bounding-box extent only, so moved holes and moved parts read as "rebuilt alike" (G2), and in CI it has not compared a single object of the commit under test in any of the 22 runs sampled since 20 November (14 recent main, 4 pull request, 4 older main; the one other sampled run changed nothing in scope): it times out on the base side, writes no table and reports success (G1, G3, G8). The guards' own tests check the plumbing, not the detection (G9).

## Strengths

- Content addressing is right and tested: an object's key is the git blob hashes of the kit's code and rules, its workspace's rules and its own project (dimension-diff.mjs:60-79); test/dimension-diff.test.mjs:19-30 proves a test or a document moves nothing, a project change only its own objects. A docs-only commit finished in 2 s on CI (run 45012269471).
- Discovery is complete: 163 of 163 object .json files with a design, across all five workspaces (bench 120, thin-picro 10, arm 14, leg 16, template 3).
- The memory design is careful and tested: a watchdog thread that reads RSS while the build holds the main thread, a worker restart past a budget, "not measured" results kept so later runs skip them (tests :60-91 pass in 5.1 s).
- fixings-inventory is a two-way ratchet with good messages: a rise names the object and variable, a fall asks for the record to be lowered (test :11-17); CRLF documents tested; every DELIBERATE exemption must carry a reason over 40 characters and point at a variable still in its file (:48-56).
- The migration it guards is done: the record is all zeros, and a grep of every example and template .js found no literal hole sizes.
- dimension-guards is cheap (23 s on CI) and fails the run when it fails.

## Seeded regressions (the brief's experiment)

| Regression | fixings-inventory test | dimension-diff test | dimension-diff script (`--fail`) | CI today |
|---|---|---|---|---|
| Hand-typed pilot variable 2.5 "Pilot for the lid's screws" | fails (3 of 4) | passes | n/a | dimension-guards red |
| Same, rule without a hole word / expression / `M3x8` / typed in code / in a file that mentions v.fixings | passes | passes | code-typed: shows a volume and v.fixings rows, exit 1 | green |
| Four pilots moved 1 mm in X and Y | passes | passes | "3 rebuilt alike", exit 0 | green |

## References checked

- Signed-tetrahedron volume `V = Σ a·(b×c)/6` (dimension-diff.mjs:83): the standard divergence-theorem formula for a closed, consistently wound mesh; correct (template box: 12,650.44 mm³ for 60×40×20 with walls and posts, plausible).
- GitHub Actions semantics: `continue-on-error` on a step makes its conclusion success while its outcome is failure; `timeout-minutes` on a step kills it; actions/cache saves in a post step on job success (seen: "Cache saved with key: dimension-diff-14b7cca..." after the timeout).

## Coverage

- Read fully: scripts/dimension-diff.mjs, scripts/fixings-inventory.mjs, test/dimension-diff.test.mjs, test/fixings-inventory.test.mjs, test/fixings-inventory.json, .github/workflows/test.yml:1-135, tests-ci.md F5 and its surroundings, packages/create-rulecad/template box.js.
- Skimmed: docs/fixings-and-frames.md:68-76, 214-222, 628-634; packages/cad/lib/optimise.mjs:335-350; three bench objects' .js headers.
- Actions logs read: 14 main runs and 4 pull_request runs' dimensions jobs in full via script, 5 older main runs sampled.
- Not covered: why the showcase optimisations miss the shared densities cache between runs whose fea/topopt did not change (14b7cca's run, base e71ed25) beyond the key's contents; cad's `build()` itself; publish.yml; Windows behaviour of the junction links.
- Experiments: about 20 commands (two test files run on their own, 9 inventory seeds in a scratch git copy, 2 real two-commit diffs, 3 measure/compare scripts, Actions log mining).

REPORT COMPLETE
