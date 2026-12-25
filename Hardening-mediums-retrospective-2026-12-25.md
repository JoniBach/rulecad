# rulecad hardening: retrospective on the medium issues, 18 to 25 December 2026

rulecad is an open kit for designing printable parts, mechanisms and circuit boards in code, with checks that judge
each design. It is published as 21 packages on npm. This page looks back at the second leg of the hardening that
followed the review of November 2026: the medium-priority issues. It follows the
[progress report to 14 December 2026](Hardening-progress-report-2026-12-14). It says what was done, what went wrong
and what was learned about the method. Counts were taken from GitHub on 25 December 2026, between 19:08 and
19:46 UTC.

## In short

- **212 of 213 medium issues are closed.** 94 were closed in this leg and 118 before it. The one left,
  [#798](https://github.com/JoniBach/rulecad/issues/798), stays open to watch for a CI hang (a test that never ends).
- **91 pull requests closed the 94 issues**, in 7 days and 3 hours from the first merge to the last. The last,
  [PR #974](https://github.com/JoniBach/rulecad/pull/974), merged on 25 December at 19:07 UTC.
- **5 releases** (10 to 14) put 74 package versions on npm from 19 to 23 December;
  [@rulecad/cad](https://www.npmjs.com/package/@rulecad/cad) went from 0.16.0 to 0.20.0. 78 of the 94 issues are on
  npm; 16 are on main and wait for release 15.
- **Checked before each merge:** 90 of the 91 pull requests record an independent review, and 79 of those reviews
  fixed or added something. 12 had an attack round; 11 of the 12 found a way round the first version.
- **More tests:** each change runs 3,607 tests per platform, against 2,534 on 14 December.
- **What went wrong:** main failed its tests in two spells (5 h 25 min and 2 h 42 min). Release 11 shipped a pcb that
  could not export KiCad files for 3 h 26 min. Two issues were closed before they were finished.
- **CI set the pace:** 63 of 104 test runs on main were green on the first attempt, against 151 of 175 in the first
  leg. From 22 to 24 December, 94 of 182 macOS test parts on main found no machine.
- **Open:** macOS did not run on PR #974 before it merged; main is not protected on GitHub; the notes that 32 of
  the last 51 pull requests left for the owner are not yet issues.

## The work

On 14 December there were 203 medium issues: 118 closed and 85 open. The work itself added 10 more, which makes
213. The order was the one the progress report gave: first the issues where a check can give a wrong result, then
the cad command, the repository and CI, then the documents.

| Stage | Merged (UTC) | Medium issues closed | Pull requests |
|---|---|---|---|
| 4: wrong results first | 18 to 19 Dec | 33 | 31 |
| The release job, mended | 19 Dec | 1 | 1 |
| Issues from stage 4's notes | 19 to 20 Dec | 8 | 8 |
| 5: structure, cad, CI, documents | 20 to 25 Dec | 52 | 51 |
| **Total** | | **94** | **91** |

| Day (UTC) | Medium issues closed | Closed in all |
|---|---|---|
| 18 Dec | 13 | 131 |
| 19 Dec | 22 | 153 |
| 20 Dec | 17 | 170 |
| 21 Dec | 8 | 178 |
| 22 Dec | 10 | 188 |
| 23 Dec | 16 | 204 |
| 24 Dec | 7 | 211 |
| 25 Dec | 1 | 212 |

- **By area**, as each issue names it: cad 20, the repository as a whole 18, documents 9, flexures 7, CI 6, pcb 6,
  topopt 4, and 24 across 12 other areas. All 21 packages got a new version.
- **By kind:** 26 clean code, 13 structure, 13 documents, 8 speed, 7 ease of use, 7 tests, 10 results that could
  mislead (6 wrong results, 4 checks that passed what they should fail) and 10 others.
- **Other pull requests:** 14 more belong to this leg and closed no medium issue: 7 hardening changes, 5 releases
  and 2 updates of outside packages.

How a change got from an issue to main:

1. One issue made one pull request (88 times), or two related issues made one (3 times).
2. An implementing agent wrote a test, saw it fail on the old code, then made the change.
3. An independent reviewing agent, who did not write it, reviewed it and corrected what was short.
4. For 12 changes, an attacking agent then tried to break it.
5. The implementing agent noted the green test run and labelled the pull request `lead-merge`; the lead session
   merged it. The median time from opening to merge was 2.0 hours.

One session led the leg until 24 December, about 15:08 UTC, when it lost its connection. A second took over that
evening (the lead's session notes).

## What has improved

### 1. Checks and results that can be trusted

**21 issues closed**; 9 of them were results that could mislead.

- **Boards:** a part with oval or rectangular pads gets a real place in the KiCad files, where it had been written
  as "not a number" ([#805](https://github.com/JoniBach/rulecad/issues/805)).
- **Flat mechanisms:** the frame check loads the frame only where a push bears on the print
  ([#806](https://github.com/JoniBach/rulecad/issues/806)).
- **Screws:** "mild steel" is judged as steel; the check had read only the first word of a material's name
  ([#857](https://github.com/JoniBach/rulecad/issues/857)).

**A unit a thousand times out passed in silence** ([#861](https://github.com/JoniBach/rulecad/issues/861),
[PR #899](https://github.com/JoniBach/rulecad/pull/899))
- Before: a rule of 2.1 GPa could be used where a design said MPa, with nothing said.
- Now: mixing GPa, kPa, Pa, psi or ksi with MPa gives a warning that names both units.
- How it is known: all six new tests fail on the old code; the review found two more gaps and closed them.

### 2. Ready for a front end, and cleaner to change

**40 issues closed**: 26 on clean code and 14 on structure.

- **One table of commands** drives cad's help and options; an option a command does not take is now refused
  ([#497](https://github.com/JoniBach/rulecad/issues/497)).
- **`--json` answers** have a published format and one shape for a finding
  ([#504](https://github.com/JoniBach/rulecad/issues/504)).
- **In a browser:** cad's core modules load there, and four packages can do their heavy sums off the page's own
  thread ([#510](https://github.com/JoniBach/rulecad/issues/510)).
- **Codes:** every refusal in fea, flexures, topopt, fixings and frames carries a code; 15 packages each list their
  finding codes in one place, held by a test.

**A caller could not tell one refusal from another** ([#482](https://github.com/JoniBach/rulecad/issues/482),
[PR #918](https://github.com/JoniBach/rulecad/pull/918), [PR #974](https://github.com/JoniBach/rulecad/pull/974))
- Before: `cad check --json` answered `cad.refused` whether a screw did not exist or a frame was too small.
- Now: the package's own code, such as `fixings.name`, is passed on. The words are the same.
- How it is known: eleven bad assemblies gave the same words before and after, with only the code changed; each new
  test file fails with the fix taken out.

### 3. The front door, guards and speed

**33 issues closed**: 15 on the front door, 10 on guards and 8 on speed.

- **Documents:** every README code block runs as written, held by a test.
- **Install:** a fresh install of pcb is 90 packages and about 110 MB, against 363 and about 850 MB
  ([#456](https://github.com/JoniBach/rulecad/issues/456)). One line of that issue is not met: two unused copies of
  a web framework still install.
- **Guards:** security notices on the outside packages the kit uses are watched; a written
  [stability policy](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what a version number promises.
- **Speed:** a nested-part overlap test takes about 0.6 s against over a minute.

## What went wrong

1. **Main failed its tests in two spells.**
   - From 18 December 22:46 UTC, 5 h 25 min: 3 of 6 runs failed. A test left files in the examples folder and a
     guard counted them ([#839](https://github.com/JoniBach/rulecad/issues/839)). CI now fails on a file left behind.
   - 22 December, 2 h 42 min: [PR #936](https://github.com/JoniBach/rulecad/pull/936) added a guard that every finding
     code is listed, and [PR #937](https://github.com/JoniBach/rulecad/pull/937) added a code. Each was green alone.
2. **Release 11 shipped a fault.** For 3 h 26 min, pcb 0.13.0 on npm could not export a board's KiCad files
   ([#910](https://github.com/JoniBach/rulecad/issues/910)). The lighter install had dropped a package the export
   needs; the repository still had it, so CI passed. The fresh-install check found it.
3. **A fix broke the release job.** After [PR #821](https://github.com/JoniBach/rulecad/pull/821), release 10 had no
   GitHub Releases until [PR #855](https://github.com/JoniBach/rulecad/pull/855). The tests called the script's
   function and never started the script as the job does.
4. **Two issues were closed before they were finished.** #482 was closed by PR #918 and reopened 12 seconds later; its
   second half waited 4 days and 12 hours. [#813](https://github.com/JoniBach/rulecad/issues/813) was reopened a day
   after its fix merged.
5. **Release 14 was cut twice.** The first cut went stale when a pull request merged ahead of it; 13 h 18 min passed
   from that cut to the merge of the second.
6. **CI was short of machines.** On main from 22 to 24 December, 94 of 182 macOS test parts found no machine, and
   7 commits never ran all their macOS parts. The `tests` check passes in that case and says macOS did not run.
7. **The quick job outgrew its limit.** 6 first attempts on main were stopped at its 10 minutes on 22 and
   23 December, and 3 more runs on 25 December, when 448 of 569 test files counted as quick
   ([PR #991](https://github.com/JoniBach/rulecad/pull/991), open).
8. **A test that fails now and then was not chased.** An fea thread test failed on main once, on 23 December
   ([test run 51370343386](https://github.com/JoniBach/rulecad/actions/runs/51370343386)), and the run was not run
   again. The same fault failed PR #974 two days later. The fix is
   [PR #990](https://github.com/JoniBach/rulecad/pull/990), open.
9. **The last pull request took 10 h 14 min.** PR #974 was reviewed within 40 minutes of opening. Then a documents
   guard failed (a list item of 676 characters, limit about 600), the fea test above failed, its quick job twice
   waited 1 h 40 min or more for a machine, and it conflicted with main and was brought up to date. It merged with
   every Linux and Windows job green and its three macOS parts 90 minutes in the queue, so its `tests` check had not
   run. The lead session then cancelled the run that was left over.
   [CONTRIBUTING.md](https://github.com/JoniBach/rulecad/blob/main/CONTRIBUTING.md) says to merge only when the
   `tests` check has passed. The owner's standing rule is that macOS does not hold a pull request during the shortage
   and is checked on main, and the owner was told of the merge (the lead's session notes).
10. **The record thinned.** The last stage note on the tracking issue is from 21 December, 12:33 UTC; 35 of the 94
    closures came after it.
11. **Usage limits.** The tracking issue records two stops at the usage line on 21 December. On the evening of
    24 December a limit stopped the first large parallel run after about 80 minutes; work restarted next morning at
    five batches at a time (the lead's session notes).

## What we would do differently, and what was learned

- **The independent review earns its place.** 79 of 90 reviews changed the work. Attack rounds are worth running
  outside the security label: 11 of 12 found a way round.
- **A merged pull request is not a closed issue.** We would read each issue's "Done when" against main before closing
  it, and split an issue that spans two batches when planning, not at the merge.
- **Test the thing as it is run.** Both faults that reached a release were tested another way: a script called as
  a function, an install taken from the repository. Both are now tested as a user would run them.
- **Two green pull requests can break main together.** It happened on 22 December (item 1), and release 14's first
  cut went stale the same way (item 5). We would test each pull request on the current main before merging
  ([PR #987](https://github.com/JoniBach/rulecad/pull/987), open), and hold merges while a release is cut.
- **CI capacity, not writing, set the pace.** At most 20 jobs ran at once, 5 of them on macOS (measured in PR #987).
  We would raise a limit before it is hit, open no more batches than the queue can take, and chase a test the first
  time it fails without cause.
- **Measure a fault before guessing at it.** The hang was reported on 12 December. Time limits named its place on
  18 December and PR #888 found the cause on 19 December. In main's 68 runs from then to 24 December, no test part
  failed for a hang.
- **Keep the record on GitHub.** The second session could take over because the state was there: the label, the
  green-run notes, the open pull requests. We would write a stage note at each stop and file follow-ups at the end
  of each stage.

## The evidence in figures

| Measure | 14 December | 24 December |
|---|---|---|
| Medium issues closed | 118 of 203 | 211 of 213 |
| Tests per platform, each change | 2,534 | 3,607 |
| Test files | 330 | 510 |
| Green run on main | 30.8 min | 37.8 min |
| Main green, first attempt | 151 of 175 | 63 of 104 |

- "24 December" is main after [PR #965](https://github.com/JoniBach/rulecad/pull/965), the last merge of stage 5.
  PR #974 closed the 212th issue a day later.
- 30.8 minutes is one run. 37.8 minutes is the median of 49 runs green on the first attempt, from 19 December
  06:00 UTC, after the first day's queues.
- "Main green" compares the first leg with this one. Of the 104 runs, 22 more passed everything but macOS, which
  found no machine, and 19 had a failure or a job stopped at its limit. After reruns 92 were green on every platform.
- The 91 pull requests added 185,536 lines and removed 50,659, test data and generated files included. The median
  pull request changed 998 lines; CONTRIBUTING.md asks for a few hundred.
- No test coverage figures exist yet. A weekly coverage run was added
  ([PR #930](https://github.com/JoniBach/rulecad/pull/930)); its first scheduled run is on 28 December.

## Releases

| Release | Versions | Fresh-install check |
|---|---|---|
| 10, 19 Dec | 18, cad 0.17.0 | good |
| 11, 20 Dec | 19, cad 0.18.0 | problems |
| 12, 21 Dec | 1, pcb 0.13.1 | good |
| 13, 21 Dec | 15, cad 0.19.0 | good |
| 14, 23 Dec | 21, cad 0.20.0 | not recorded |

- "Good" means the published packages showed no fault. Release 10's check also found that the release had no GitHub
  Releases (item 3 above). Release 11's found #910; release 12 mended it.
- No check of release 14 is recorded on GitHub; whether one was made is not established.
- The publish runs of releases 11 to 14 passed on the first attempt. In the first nine releases each needed a rerun.
- 16 of the 91 pull requests merged after release 14. Some change tests or documents only.

## How each change is checked

Three kinds of evidence are kept apart. The first two are counted from the 91 pull requests' own records, written by
the agents; they are not a CI run of the old code.

1. **A test that fails without the change.** 87 of the 91 records say a new test or guard was seen to fail on the old
   code, or with the fix taken out. The other 4 do not: 3 were moves or tidy-ups held by tests already there or by
   comparing output, and 1 measured an install.
2. **An independent review or attack round.** 90 of 91 record a review; 79 fixed or added something and 11 found
   nothing to change. [PR #855](https://github.com/JoniBach/rulecad/pull/855) records none. 12 record an attack round.
3. **A check from a fresh install.** One for each of releases 10 to 13.

An example of faults caught before a merge: in the change that lets a program open a workspace
([#500](https://github.com/JoniBach/rulecad/issues/500), [PR #960](https://github.com/JoniBach/rulecad/pull/960)),
the review found four faults, among them paths in capital letters slipping past the link check. The attack round
then found four ways round. All were closed.

## Open work and known limits

- **#798 stays open to watch.** [PR #888](https://github.com/JoniBach/rulecad/pull/888) found the cause of the hang:
  Node 24, the program that runs the tests, could wait for ever while exiting. The issue asks for a week of main's
  test parts with no test file stopped at its 480-second limit; the tracking note says about two weeks.
- **macOS and PR #974:** its macOS parts did not run. At 19:45 UTC main's own run on its merge was still queued.
  The lead session had cancelled the 15 earlier runs on main that day, each when a newer merge took its place, to
  free the queue (the lead's session notes). So no commit of 25 December had yet finished a test run on main.
- **Branch protection is off:** GitHub lists no rule for main. Turning it on needs the owner.
- **Follow-ups:** 32 of the 51 pull requests of stage 5 leave notes for the owner. No review issue has been opened
  since 20 December, so whether these notes are sorted is not established.
- **Three fixes are open:** PR #990, PR #991 and PR #987, all named above.
- **For the owner:** [PR #835](https://github.com/JoniBach/rulecad/pull/835), an update of the 3D library that
  moves results (the tracking note of 20 December), is left open. Every package is marked experimental until the
  owner names the stable parts.
- **Limits of the evidence:**
  - reviews and attacks were made by automated agents, not an outside party;
  - no outside user has reported on these changes;
  - no printed part or built board was tested in this work.

## Next

The low-priority issues are under way and will have a page of their own: 25 of 61 were open at 19:45 UTC.
Release 15 is to publish what has merged since release 14.

## Glossary

- **Agent:** a program that works under the owner's rules. An implementing agent writes a change; an independent
  reviewing agent checks it; in an attack round an attacking agent tries to break it.
- **Batch, stage:** one pull request's worth of work; a set of batches run together. The tracking issue calls these
  two stages p4 and p5.
- **Branch protection:** a GitHub setting that blocks merging into a branch until its checks pass.
- **cad:** the kit's command-line tool, which builds, checks and exports designs.
- **CI (continuous integration):** the tests GitHub runs on every change, here on Linux, Windows and macOS. A green
  run is one in which every test passed.
- **Code:** a short fixed name for a refusal or a finding, such as `fixings.name`, that a program can test for.
- **fea, fixings, flexures, frames, pcb, topopt:** the kit's packages for stress, screws, bending parts, beam frames,
  circuit boards and shaping a part to its load.
- **Fresh-install check:** installing the published packages in an empty folder, as a new user would, and trying the
  changes there.
- **Front door / front end:** a newcomer's first steps with the kit / a program that calls the kit's checks
  directly.
- **Guard:** a test that holds a rule across the whole repository, such as "every code is listed".
- **KiCad:** a common program for circuit board layout and manufacture files.
- **Lead session:** the session that plans the batches, starts the agents, merges and reports to the owner.
- **Main:** the repository's main line of code, from which releases are made.
- **npm:** the public registry where JavaScript packages are published.
- **Part (test part):** one of three slices of the tests that run side by side on each platform.
- **Quick job:** the CI job that runs only the quick test files, for a first verdict.
- **`tests` check:** one CI check that stands for all the test jobs.
- **Usage line:** the share of the agents' weekly allowance of work at which the work stops.

## Sources

- Tracking issue, with the lead's notes for each stage to 21 December:
  [#336](https://github.com/JoniBach/rulecad/issues/336)
- Earlier pages on this wiki: [progress report to 14 December 2026](Hardening-progress-report-2026-12-14),
  [in-depth review of 27 November 2026](In-depth-review-2026-11-27)
- Releases: [the releases page](https://github.com/JoniBach/rulecad/releases); release pull requests
  [#852](https://github.com/JoniBach/rulecad/pull/852), [#908](https://github.com/JoniBach/rulecad/pull/908),
  [#913](https://github.com/JoniBach/rulecad/pull/913), [#922](https://github.com/JoniBach/rulecad/pull/922),
  [#953](https://github.com/JoniBach/rulecad/pull/953)
- Rules: CONTRIBUTING.md and STABILITY.md, linked above,
  [SECURITY.md](https://github.com/JoniBach/rulecad/blob/main/SECURITY.md) and
  [the test workflow](https://github.com/JoniBach/rulecad/blob/main/.github/workflows/test.yml)
- Counts: GitHub issues labelled `review-2026-11` and `priority: medium`, the pull requests that closed them and
  their written records, CI runs and job logs on main from 18 to 25 December, the repository at the merges of PR #965
  and PR #974, and `npm view`, all read on 25 December 2026.
- The lead's session notes of 24 and 25 December, for the session handover, the usage limit of 24 December and the
  owner's standing rule on macOS. These are not on GitHub.
