# rulecad review: tests and continuous integration (unit tests-ci)

Progress: complete (see REPORT COMPLETE at the end).

## Assessment

Main is green at 14b7cca (27 Nov, #333 merged): all 9 jobs of test run 46006256847 passed, 861 tests, 859 pass, 2 skipped. Every failure in the local logs is accounted for: the three "ships every module it imports" tests (fea, fixings, frames) were test defects introduced by #334 and fixed by #335; the TPU refusal test was a real gap in a refusal message, also fixed by #335; the printcheck timing failure I hit is a wall-clock assertion that fails under load (F8). Nothing in the logs is a defect still on main.

The tests themselves are the strongest part of this unit. They are behavioural, mostly hand-worked against textbook or independent figures, and nearly half assert a failure or a refusal. In a sample of 40 tests, 35 assert real behaviour against an independent expectation, 2 pin the project's own output or policy, 2 only check that a command runs and reports in the expected shape, and 1 never runs on CI. Coverage, where measurable, is 75-94% by branch.

What holds it back is speed and CI plumbing. One run costs about 310 runner-minutes; one file (cad/test.mjs, 7,386 lines, about 55 serial minutes) sets the wall time; the Node 20 job runs 84 of its 90 allowed minutes; every PR commit runs the 9-job workflow twice with no cancellation, and publish runs the suite a third time, which flooded the concurrent-job limit on 26 Nov (jobs queued up to 160 minutes). Main has no branch protection, and on 26 Nov three PRs were merged with checks still queued or cancelled, leaving main red for about 19 hours. Two jobs report green while failing: dimensions times out on every run, and Pages fails half of its deploys.

## Strengths (keep these)

- Tests check engineering figures against hand working written in the test: packages/fixings/test.mjs seating test works the bearing ring area pi/4 (5.5² - 3.5²) = 14.137 mm² and the pressures in comments, then asserts them; flexures checks a strip against beam theory and G J (sample #16), topopt checks gradients against finite differences (#37), robots checks manipulability against l1 l2 |sin q2| (#31).
- Refusals are tested as first-class behaviour: 819 assert.throws/rejects calls, all but 3 with a message matcher; 47% of 807 statically counted tests contain a failure, refusal or non-zero-exit assertion (frames 82%, create-rulecad 70%, model-link 67%).
- Strong isolation in the biggest file: each cad test makes its own workspace with mkdtempSync and removes it in finally (packages/cad/test.mjs:14-22); no top-level mutable state, no process.chdir and no process.env writes in cad, flexures, frames, fixings or topopt test files.
- Docs are tested as code: READMEs' examples run and their printed output is compared (fixings, motors, gears), EXAMPLES.md is walked end to end, and the TUTORIAL is executed.
- The cross-platform matrix earns its cost: Windows found the ENOENT race (#333) and CRLF issues the tests now guard against.
- Cross-package guards exist: test/zero-deps.test.mjs, test/import-loops.test.mjs, test/fresh-install.sh (packs every package and installs as a stranger), firmware compiled and run on a simulated AVR.

## Sample of 40 tests (deterministic: every 20th of the 807 statically found top-level tests)

Classes: A = asserts real behaviour against an independent expectation (hand working, theory, round trip, invariant, refusal); B = pins its own output or project policy; C = only checks it runs and prints the expected shape.

| # | File | Test (abridged) | Class |
|---|---|---|---|
| 1 | cad | fasten: bracket passes; moved 1 mm etc. each fail by name | A |
| 2 | cad | cad measure and cad match round trip | A |
| 3 | cad | mechanism problem: optimise reports how far the output moves | C (any number passes) |
| 4 | cad | measured from the slot coupon lands in the rule set | A |
| 5 | cad | beam operations; tap with no bore refused | A |
| 6 | cad | guides: MGN12 rail, carriage past its moment rating fails | A |
| 7 | cad | beam.printable: 400 mm gantry beam needs aluminium | A |
| 8 | cad | frame sizing: racking by a hand figure | A |
| 9 | create-rulecad | npm create rulecad: soap tray passes every check | C (smoke) |
| 10 | fea | thinShare from a two-cell opening | A |
| 11 | fixings | coupon's measured insert hole read first | A |
| 12 | fixings | seating pressure, hand-worked | A |
| 13 | fixings | printed bolt refused by screwLoad etc. | A |
| 14 | flexures | parallel guide: twice the stiffness, drop formula | A |
| 15 | flexures | tweezers stiffness and strain | A |
| 16 | flexures | out of plane: beam theory and G J | A |
| 17 | flexures | curvedLeaf frame | A |
| 18 | flexures | linkages refuse what is not a size | A |
| 19 | flexures | kirigami neck FE against the table | A |
| 20 | frames | the package: ready, typed, its dependencies | B |
| 21 | frames | beams refuse bad input by name | A |
| 22 | frames | panel weight from density | A |
| 23 | frames | printed section by the textbook | A |
| 24 | gears | rack flank angle and pitch | A |
| 25 | keyboard-layout | key centres | A |
| 26 | model-link | fab zip in link; bad names refused | A |
| 27 | pcb | fromKicad holes, ovals, slots | A |
| 28 | pcb | source routing kept | A |
| 29 | pcb | KiCad plots fab files | A, never runs on CI (F9) |
| 30 | printcheck | finding's at inside its box | A (invariant) |
| 31 | robots | manipulability closed form | A |
| 32 | robots | SVG replays within 0.1 mm | A |
| 33 | rules | profile and slot naming policy | B |
| 34 | shapes | seats print unsupported (via printcheck) | A |
| 35 | topopt | load off the material refused | A |
| 36 | topopt | refine conserves material | A |
| 37 | topopt | tool radius filter, gradient vs finite differences | A |
| 38 | variables | resolve errors carry code and path | A |
| 39 | test/ | dimension-diff names what moved | A |
| 40 | test/ | fixings-inventory: a typed 2.9 is caught | A |

Shares: A 36 of 40 (90%; 35 that run on CI), B 2 (5%), C 2 (5%). Tests in the sample that assert a failure or refusal: 13 of 40 (33%); statically over all files: 47% contain one, 28% contain assert.throws/rejects.

## Timing (measured)

- CI, ubuntu 24, 14b7cca: 62.6 min for `npm test`; sum of per-test times 99 min; 7 tests make half; 94 over 10 s; 583 of 859 under 1 s. Slowest: EXAMPLES.md walk-through 1,586 s (cad), lamina broken 459 s (flexures), --machine leg 295 s, --machine frame 221 s, plates and kit 177 s, generated frames 171 s, --machine arm 159 s, frame sizing 147 s.
- Job times (latest green runs): ubuntu 20 83-84 min, ubuntu 24 63-73, macOS 71-73, Windows 45-47, dimensions 26 (timed out), browser 2, firmware 3, fresh-install 1, dimension-guards under 1; publish 66 (the suite again).
- Local, one file at a time (26 Nov, loaded 8-core Mac): create-rulecad 1,746 s, topopt 586, frames 239 (170 at e71ed25), pcb 219, fea 53-89, fixings 50-53, gears 41, shapes 14, printcheck 7, all others 0-10; cad stopped at 4,196 s; flexures not run.

## Plan for a faster, more trustworthy suite

1. Workflow triggers: `push` on main only plus `pull_request`; a `concurrency` group per ref with cancel-in-progress off main. Halves branch runs at once.
2. Two tiers. Tier 1 (required, every PR, target 10 minutes): the fast group of 21 files on Linux Node 22 and 24, Windows 24, macOS 24; types; zero-deps, import-loops, fresh-install, browser. Tier 2 (required on PR, sharded): cad split into test/*.test.mjs by command, flexures, frames, topopt, pcb, create-rulecad, run with `--test-shard=i/4` on Linux 24 only; full matrix nightly and on release PRs.
3. Move the five longest end-to-end tests (EXAMPLES.md walk-through, --machine leg, frame, arm, plates and kit) to a nightly job; keep a cut-down smoke of each in tier 2.
4. Give tests an in-memory laminaCache (packages/flexures/cache.mjs:12) shared within a file, so identical lamina stages are not solved again in each test.
5. Publish: run on `workflow_run` of a green test on main, never re-run the suite; add timeout-minutes.
6. Branch protection on main requiring tier 1 and tier 2.
7. Make silent-green jobs speak: dimensions reports how many objects it measured and warns on timeout; Pages retries.
8. Hygiene: `cad()` throws on non-zero exit; examples write to tmp, never to package folders; replace wall-clock budgets with counted work; assert finding codes over sentences.
9. Measure coverage weekly on the fast group and the shardable heavy files; publish the branch figure.

## References checked

- Node.js release schedule (Node 20 end of life 30 April 2026; 22 maintenance LTS; 24 active LTS) from memory of the published schedule, not fetched.
- node:test behaviour: files run in parallel processes, top-level tests in a file run in series by default; `--test-shard` exists since Node 20.5.
- GitHub Actions: public repositories use standard runners at no charge; concurrent-job limits per account (about 20 on the free plan, 5 macOS) are the queue mechanism observed.

## Coverage of this review

- Read fully: .github/workflows/test.yml, pages.yml, publish.yml (first 60 lines, the whole job), test/fresh-install.sh, scripts/shipped.mjs, packages/flexures/cache.mjs (first 60 lines), the 40 sampled tests' openings (first 9 lines each), packages/cad/test.mjs:1-80, packages/fixings/test.mjs:900-935, packages/motors/test.mjs:200-235, packages/printcheck/test.mjs:150-160, /tmp/rulecad-review/tests/summary.tsv and the three failing logs, the e71ed25 rerun.
- Skimmed: the rest of the test files by grep and a static census (scratch/tests-ci/census.mjs); docs/review-2026-11.md test sections; test/*.browser.mjs headers.
- Not covered: the full bodies of most of the 861 tests; coverage of cad, flexures, frames, topopt, fixings, pcb, create-rulecad (too heavy under the ground rules); order dependence by shuffled runs (only read for shared state); the browser tests were not run locally; Pages and publish logs beyond the failures sampled.

## Findings (added as found)

### F1 (high, ci_reliability, reproduced from Actions data) The Node 20 Linux test job runs 83-84 minutes against a 90-minute limit; the suite's critical path is one 26-minute test

- Evidence: `gh api repos/JoniBach/rulecad/actions/runs/<id>/jobs` for the two latest green main runs (46006256847 at 14b7cca, 45977886335 at e71ed25): `test (ubuntu-latest, 20)` ran 84 and 83 min; ubuntu 24 63 and 73; macOS 71 and 73; Windows 45 and 47. `.github/workflows/test.yml` sets `timeout-minutes: 90`. The node --test summary on ubuntu 24 (14b7cca): 861 tests, 859 pass, 2 skipped, duration_ms 3,756,279 (62.6 min).
- Per-test durations parsed from that job's log (script `/tmp/rulecad-review/scratch/tests-ci/durs.mjs`): the sum of all top-level test times is 99 min; 7 tests make half of it. Slowest: `the worked examples: every file and command in EXAMPLES.md works as written` (packages/cad/test.mjs) 1,586 s; `a lamina mechanism, broken` (packages/flexures/test.mjs:398) 459 s; `--machine leg` 295 s; `--machine frame` 221 s; `cad plates and cad kit` 177 s; `generated frames` 171 s; `--machine arm` 159 s; `frame sizing` 147 s. 94 tests take over 10 s, 12 over 60 s; 583 of 859 take under 1 s.
- Impact: a few more slow tests, or a slower runner image, turn main red by timeout with no test failing; every PR waits 1.5 h for a verdict.
- Fix: split the matrix job into a fast job (all files but cad/flexures/frames/topopt/create-rulecad/pcb, about 5 min) and shards of the heavy files (`node --test --test-shard=i/n`, Node 20.5+); move the EXAMPLES.md walk-through and the `--machine` fresh-workspace tests into a nightly or `main`-only job; run Node 20 only on the fast job.

### F2 (high, ci_reliability, reproduced) The 26 Nov "queued for hours" was the account's concurrent-job limit flooded by duplicate push + pull_request runs with no concurrency group; `publish` repeats the whole suite

- Evidence: run 45846551199 (test on d9d07f7): jobs queued 62 to 160 min before a runner started (dimension-guards 150, ubuntu tests 151-152, dimensions 160). In the 300 most recent runs (24-27 Nov, `runs300.tsv`): branch `push` test runs 169 (104 cancelled), branch `pull_request` runs 70 (34 cancelled); every PR branch commit started the 9-job test workflow twice (on: [push, pull_request]), e.g. fix-dotfile-race f5cf4f9 at 09:57:48 and 09:57:53. About 70 runs were cancelled by hand at 15:12-15:13 on 26 Nov. test.yml has no `concurrency:` key, so superseded commits keep running. publish.yml runs `npm test` again in full (run 45977886193: 66 min) with no `timeout-minutes` (default 360) and `concurrency: publish` queues each push behind the previous one: "publish in progress for over an hour" is simply the second full suite. Billing is not the cause: the repo is public, standard runners cost nothing; the job-minute cost of one green main push is about 310 runner-minutes for test (sum of job times in 45977886335) plus 66 for publish, of which macOS 73.
- Impact: a burst of 7 PR pushes (the owner's normal rhythm) queues about 120 jobs of 45-85 min; feedback slides from 1.5 h to 4-6 h (main test wall time median 161 min, max 390 min over 24-27 Nov).
- Fix: `on: { push: { branches: [main] }, pull_request: {} }`; `concurrency: { group: test-${{ github.ref }}, cancel-in-progress: ${{ github.ref != 'refs/heads/main' }} }`; let publish depend on the test workflow's result (`workflow_run`, or a `needs:` job in one workflow) instead of re-running it, and give it `timeout-minutes`.

### F3 (medium, ci_reliability, read) Main's failure rate: 8 of the last 60 test runs on main failed (13%), all real test failures, none flaky infrastructure in the sample checked

- Evidence: `gh run list --workflow test.yml --branch main --limit 60` (9 Nov to 27 Nov): 52 success, 8 failure (c079c2f, 5b3caf6, 87b00bb, 739acff, dad1b91, b22b031, e776091, d9d07f7). The d9d07f7 failure (`gh run view 45846551199 --log-failed`) is the same 4 tests on all four matrix legs: three "the package ... ships every module it imports" tests (fea, fixings, frames) and "printed fittings in TPU: refused by name as a rubber". The three files tests were test defects: #334 turned package.json `files` into patterns and the tests still read it literally (fixed by #335 via scripts/shipped.mjs); the TPU one was a real gap in the refusal's message list (also #335). Locally at e71ed25 fea, fixings and frames pass (50, 69, 77 tests; /tmp/rulecad-review/tests-e71ed25/summary.tsv). Runs at e71ed25 and 14b7cca (#333 merged) are green on all 9 jobs. Pages failed 7 of 20 main runs in the same window (not examined further: deploy, not tests).
- Verdict on "is main green": yes, at 14b7cca. Main was red for about 19 hours (26 Nov 14:32 to 27 Nov 09:56) because PRs were merged while their checks were still queued (b22b031, e776091, d9d07f7 merged within 40 minutes). PR 334 (d9d07f7) shows 18 checks, all CANCELLED (`gh pr view 334 --json statusCheckRollup`); `gh api repos/JoniBach/rulecad/branches/main/protection` returns "Branch not protected" and there are no rulesets.
- Fix: branch protection with required checks (a fast required job makes this affordable), so a merge waits for green.

### F4 (medium, test_maintainability, reproduced) Tests write scratch scripts into tracked package folders, which raced with other tests reading those folders (the #333 ENOENT) and would be packed by npm if left behind

- Evidence: packages/fixings/test.mjs:913 writes `./.readme-example-${i}.mjs` beside the sources, packages/motors/test.mjs:209 and packages/gears/test.mjs:224 `./.readme-example.mjs`; removal is in `finally`, so a killed run leaves them. Meanwhile other tests `readdirSync` the package folders (packages/flexures/test/files.test.mjs:12, cad's helper-package source check), which is how Windows saw ENOENT; #333 fixed it by skipping dot-files (scripts/shipped.mjs:15) rather than by keeping test output out of the package. Reproduced packing: a copy of packages/fixings with `.readme-example-13.mjs` in it, `npm pack --dry-run --json` lists `.readme-example-13.mjs` among its 29 files (files pattern `*.mjs` matches dot-files).
- Fix: write examples to `fs.mkdtempSync(os.tmpdir())` and resolve the package by a `node_modules` symlink or an import map (the cad tests' `workspace()` already does this), or run them with `node --input-type=module -e` from the package's cwd.

### F5 (medium, ci_reliability, reproduced from Actions data) The `dimensions` job times out at 25 minutes on every main run and is shown green

- Evidence: for the 12 most recent green main runs (46006256847 back to 45589184635), the `dimensions` job's check-run annotations each include "The action 'Run node scripts/dimension-diff.mjs <base> HEAD --md --jobs 1 >> "$GITHUB_STEP_SUMMARY"' has timed out after 25 minutes." and the step's conclusion is `success` (test.yml: step `timeout-minutes: 25`, `continue-on-error: true` on the step and on the job). In 46006256847 the step ran 13:20:54 to 13:46:07.
- Impact: the dimension table, the one place a change's effect on example parts' sizes is shown, is incomplete on every run and nobody is told; 26 runner-minutes a push for a partial report.
- Fix: run it only on pull requests that touch `packages/` or `examples/`, with the cache keyed by what each object is built from (it already is) and a smaller default list; print "N of M objects measured" at the top of the summary, and make a timeout a visible warning annotation of its own.

### F6 (medium, test_maintainability, read) Over 640 command calls in cad/test.mjs still go through a helper that discards the exit code

- Evidence: packages/cad/test.mjs:20, `const cad = (...a) => { try { return execFileSync(...) } catch (e) { return \`${e.stdout}${e.stderr}\`; } }`; `grep -cE "\bcad\(" packages/cad/test.mjs` = 641, against 86 `run(` calls and the spawnSync helpers that keep `status` (lines 270, 331, 436, 1072). The 6 Nov review (docs/review-2026-11.md:163) flagged this helper and added a second one "for the new tests"; the old one remains the default. Example: the mechanism test (`a mechanism problem: cad optimise reports how far the output moves its way`) asserts only `/the output moves [\d.e-]+ mm its way .../`: any number, any exit code.
- Impact: a command that prints its report and then exits 1 (or crashes after printing) passes; success-path assertions cannot tell "worked" from "failed loudly with the same words".
- Fix: make `cad()` throw on a non-zero exit unless called as `cad.fails(...)`, which asserts the non-zero code; run it once and fix the handful of tests that rely on swallowing.

### F7 (medium, speed, reproduced) The suite's wall time is one file: cad/test.mjs runs its 168 tests serially for about 55 minutes on CI and did not finish in 70 minutes locally

- Evidence: node:test runs files in parallel but a file's top-level tests one after another. Mapping the ubuntu 24 log's per-test times to files (`census.json` names; 236 of 859 unmatched): cad/test.mjs at least 52.5 min (132 tests matched), flexures 13.6, create-rulecad 11.4, topopt 3.9, everything else under 2 min each. The local sequential run (/tmp/rulecad-review/tests/packages_cad_test.mjs.log) was stopped after 4,196 s with 45 of 46 reported tests passed. The fast group (21 files: fit, keyboard-layout, versions, variables, model-link, printcheck, shapes, smooth, motors, gears, robots, rules, fea, fixings and the eight test/*.test.mjs) took 210 s summed one at a time in summary.tsv.
- Fix: split cad/test.mjs by command (rules, check, fasten, frame, machine, optimise, examples...) into packages/cad/test/*.test.mjs, which the npm test glob already picks up; that alone lets 4 cores share it. Combined with F1's shards and moving the 26-minute EXAMPLES.md walk-through to a nightly job, a PR verdict of about 15 minutes is realistic.

### F8 (medium, test_maintainability, reproduced) A wall-clock assertion in printcheck fails under load or coverage

- Evidence: packages/printcheck/test.mjs:157 `assert.ok(Date.now() - t0 < 20000, ...)`. `node --test --experimental-test-coverage test.mjs` in packages/printcheck: `✖ slicing is quick on a part of upright walls ... an 80 mm cube took 29049 ms (it took a minute before)`; the same file without coverage passed (19 of 19) minutes later. Similar budgets: packages/model-link/test.mjs:103 (< 2000 ms) and packages/fit/test.mjs:74 (a ratio, which is the robust form).
- Fix: assert the work rather than the clock (count of layers sliced afresh, as the test's own name says: "layers the same as the one below are passed over"), or use the ratio form fit uses; keep absolute budgets in a separate `bench` script.

### F9 (low, coverage, read) The KiCad fab export is tested only where KiCad is installed, which is no CI runner

- Evidence: packages/pcb/test.mjs:781 `{ skip: !kicadCli() && 'KiCad isn\'t installed' }`; the ubuntu 24 log of 46006256847 shows `﹣ KiCad plots the fab files ... # KiCad isn't installed`. It is one of the two skipped tests in the whole run (the other is Node-20-only, packages/pcb/test.mjs:163).
- Fix: install `kicad-cli` in one Linux job (`apt-get install kicad` from the KiCad PPA, or the `kicad/kicad` container) or drop the claim that the path is tested.

### F10 (medium, ci_reliability, reproduced from Actions data) The Pages deploy fails about half the time: the deploy step cannot find the artifact the job just uploaded

- Evidence: `gh run list --workflow pages.yml --limit 40`: 16 success, 19 failure, 5 cancelled. Run 46006256773 (main, 14b7cca) failed with `Error: No artifacts named "github-pages" were found for this workflow run` from actions/deploy-pages@v4, after `actions/upload-pages-artifact@v3` succeeded in the same job (.github/workflows/pages.yml:31-35). The same error in 45814998071 and 45589184719. Nothing retries it; the site stays at an older commit until a later push succeeds.
- Impact: the public model page and docs (jonibach.github.io/rulecad) silently lag main; a reviewer or user reading docs may see behaviour that main has changed.
- Fix: upgrade to `actions/upload-pages-artifact@v4` with `deploy-pages@v4` current, split into `build` and `deploy` jobs (the documented pattern), and add a re-run on failure (`deploy-pages` is idempotent).

### F11 (low, ci_reliability, read) The matrix tests Node 20, past its end of life, and not Node 22, the LTS most users have; the actions themselves run on a deprecated runtime

- Evidence: test.yml matrix: ubuntu Node 20 and 24, macOS 24, Windows 24. Node 20 reached end of life on 30 April 2026; 19 package.json files still say `"node": ">=20"` (12), `>=20.10` (4) or `>=20.6` (3). Node 22 (maintenance LTS) is not tested anywhere, though pcb's autorouter needs it (packages/pcb/test.mjs:154 skips on Node 20). Every job carries the annotation "Node.js 20 is deprecated. The following actions target Node.js 20 but are being forced to run on Node.js 24: actions/checkout@v4, actions/setup-node@v4, actions/cache@v4".
- Fix: matrix on Node 22 (Linux) and 24 (all three systems), engines `>=22`; actions/checkout@v5 and setup-node@v5. The Node 20 job is also the slowest (84 min), so this removes F1's tightest margin.

### F12 (low, coverage, reproduced) Coverage is good where measured, but nobody measures it, and line coverage overstates it in this code style

- Evidence: `node --test --experimental-test-coverage test.mjs` run in each package folder (own modules only, branch % in brackets): variables 98.3 (85.6); versions 87.8 (75.0); fit 100 (93.3); keyboard-layout 100 (87.5); model-link 90.8 (81.7); printcheck 96.1 (92.2); smooth core 93.2 (88.1), finish 84.0 (75.9); robots 98.9 (84.8); motors 99.7 (93.9) with diagram 100 (78.6) and drivers 100 (79.5); shapes 91-100 (77-93); gears 98.9-100 (74-100); fea 97-100 (89-99.5). 10-16% of code lines in these packages are over 150 characters (several statements and ternaries on one line), so a line counts as covered when one branch on it runs: branch coverage is the honest figure, 75-94%. Uncovered examples: versions.mjs 75-77, 87-91, 107-112; smooth/finish.mjs 135-152, 216-229; model-link.mjs 191-210, 219-238. Static reachability (scratch/tests-ci/reach.mjs): all 108 modules matched by package.json `files` patterns are imported by some test; not reached by any test's import graph: packages/cad/lib/live-shape.mjs (131 lines, used only by examples/bench/projects/launcher/shape-*.mjs with --watch) and packages/cad/lib/targets/gist.mjs (the `"shorten": "gist"` link target). The sandbox modules (sandbox-run, -hooks, -preload) are reached only through child processes, which static reachability cannot see. Not measured: cad, flexures, frames, topopt, fixings, pcb, create-rulecad (too heavy for this machine under the ground rules).
- Fix: a weekly coverage job (`--experimental-test-coverage --test-coverage-branches=80` on the fast group) that posts the table; a test for the gist target with a stub `gh` on PATH.

### F13 (low, test_maintainability, read) Tests pin long sentences of user-facing text, so rewording a message breaks tests far from the change

- Evidence: across all test files, 1,528 `assert.match`/`doesNotMatch` calls, 423 of them with a literal regex of 60 or more characters (e.g. packages/cad/test.mjs:34, a 230-character NOTE line matched whole). By contrast, 819 `assert.throws`/`rejects` calls, all but 3 with a message or class matcher.
- Impact: low and partly intended (plain words are part of the product), but it makes the biggest files the costliest to change.
- Fix: assert on `code` and `values` of findings (the findings-as-data convention already provides them) and match only the key phrase of the text.

## Earlier review (6 Nov) items checked

- "The zero-dependency test read only each package's main file. Fixed: every shipped module is checked": still holds; test/zero-deps.test.mjs:9,25 reads every module through scripts/shipped.mjs.
- "Nothing covers release, status, history, diff, printed, compare or variants": now covered; packages/cad/test.mjs names those commands 37 times and test/release.test.mjs has 3 tests.
- "The test helper merged output and discarded the exit code": still the default helper, used 641 times (F6).
- "The whole run takes about 20 minutes locally": now 62 minutes on a CI runner with 4 cores; the kit tripled and the suite's wall time tripled with it (F1, F7).

## Scores

- main_is_green 4: green at 14b7cca on all 9 jobs; red for about 19 hours on 26-27 Nov through merges without checks, 8 of the last 60 main runs failed.
- meaningful_assertions 5: 90% of a 40-test sample assert behaviour against independent figures, nearly half of all tests assert a refusal.
- coverage 4: 75-94% branch coverage in the 12 packages measured; no shipped module unreached by imports; nobody measures it, and the heavy packages are unmeasured.
- speed 2: 62-84 minutes a matrix job, one serial 55-minute file, a 26-minute single test.
- ci_reliability 2: no concurrency, duplicate runs, 84 of 90 minutes, publish reruns the suite, two jobs green while failing, no branch protection.
- test_maintainability 3: good isolation, but 7,386-line file, an exit-code-swallowing helper, files written into packages, wall-clock budgets and long pinned sentences.

REPORT COMPLETE
