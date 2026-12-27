# rulecad hardening: progress report to 14 December 2026

rulecad is an open kit for designing printable parts, mechanisms and circuit boards in code, with checks that judge
each design. It is published as 21 packages on npm. This report covers the hardening that followed a review of the
kit in November 2026.

## In short

- **181 of 297 issues closed**: all 4 critical, all 55 high, 118 of 203 medium and 4 of 35 low. 85 medium and
  31 low remain open.
- **9 releases** between 29 November and 14 December put 108 new package versions on npm; all 21 packages moved on, and
  [@rulecad/cad](https://www.npmjs.com/package/@rulecad/cad) went from 0.7.97 to 0.16.0. Eight of the nine checks
  made from a fresh install passed; the first found release 1 published from a later commit.
- **Running a design safely:** 43 of 47 issues closed. The review's three critical ways for a cloned workspace to
  run code outside the sandbox were re-tried and refused in all nine release checks.
- **Checks you can believe:** 89 of 97 issues closed, all 30 high. Checks the review found passing faulty designs were
  changed to fail them; three such issues are open.
- **Steadier to build on:** 49 of 132 issues closed, all 12 high. Each change now runs 2,534 tests per platform,
  against 865; a green run took 30.8 minutes against 82.8 (one run each).
- **Checked before each merge:** 160 of 182 independent reviews found and corrected at least one problem (370 in
  all), and 26 of 30 attack rounds broke a first version before it merged.
- **Open:** half is tidying, structure and documents; 7 open issues concern checks or figures that can mislead. A CI
  hang ([#798](https://github.com/JoniBach/rulecad/issues/798)) is cut short but not explained, and main is not yet
  protected on GitHub.

## The work

The review read the whole kit as of 27 November 2026, about 63,000 lines of source. It recorded 498 findings:
3 critical, 51 high, 287 medium and 157 low. Every finding first rated critical or high went to a second reviewer
told to reproduce it: none was refuted, and 49 of the 103 were lowered. It called the engineering core strong, but
found three critical security faults and many checks that passed what they should fail. The review, like the later
reviews and attacks, was made by automated agents, not an outside party.

On 28 November 2026 the findings became 214 issues ([#337](https://github.com/JoniBach/rulecad/issues/337) to
[#550](https://github.com/JoniBach/rulecad/issues/550)) under the tracking issue
[#336](https://github.com/JoniBach/rulecad/issues/336): 4 critical, 43 high, 155 medium and 12 low, once related
findings were merged and rated again. 61 were about results a user should not believe. The owner
commissioned all of it that day and set its order, rules and stops; the first library fix merged at 14:13 UTC.
The work found 83 more issues, 17 of them about security and 12 of high priority.

How a change gets from an issue to npm:

1. One to three related issues make one pull request.
2. An automated agent is asked to write a test, see it fail on the old code, then make the fix (recorded for 158 of
   the 181 closed issues).
3. A second agent, who did not write it, reviews it and corrects what is short.
4. For most security changes (28 of 32), a third agent tries to break it; what works is closed with a test.
5. It merges when every Linux and Windows CI part is green and each macOS part is green or found no machine free.
   A release waits until the macOS parts have run.
6. After a release, a separate agent installs it fresh and re-tries the security fixes and a sample of the others.

## What has improved

Each of the 181 closed issues falls in one of three themes. 21 open issues, mostly about structure, sit outside them.

### 1. Running a design safely, and what is published

**43 of 47 issues closed**, including all 4 critical and all 13 high. GitHub's security label shows 32 closed and 0
open.

- **Sandbox:** a cloned workspace's designs, boards included, run sandboxed until trusted (11 issues).
- **Files:** cad refuses names and links that lead out of the workspace (9 issues).
- **Inputs:** model links, meshes and zip files are size-limited and checked (8 issues).
- **Publishing:** npm gets the commit that was tested and released.
- **Licence:** topopt's solver, which had followed GPL-licensed code line for line, was rewritten from the published
  papers; every package now declares MIT. No legal review was made.

**A design could switch off its own sandbox** ([#339](https://github.com/JoniBach/rulecad/issues/339),
[PR #564](https://github.com/JoniBach/rulecad/pull/564))
- Before: a design's reply could overwrite the list of trusted workspaces, so its next run had no sandbox.
- Now: every field of the reply is checked, and cache files are never written through a link.
- How it is known: a test that fails on the old code; 6 of 17 attacks broke the first fix, all closed before the
  merge; refused in all nine release checks.

**Board designs ran outside the sandbox** ([#341](https://github.com/JoniBach/rulecad/issues/341),
[PR #571](https://github.com/JoniBach/rulecad/pull/571))
- Before: one field in a settings file turned the sandbox off for board designs.
- Now: board designs run in the sandbox like any other.
- How it is known: all 7 new tests fail on the old code; 5 of 14 attacks worked: 3 were closed in the fix, 2
  older routes became [#580](https://github.com/JoniBach/rulecad/issues/580), since closed; refused in all nine
  release checks.

**A program planted in the workspace ran when cad started git**
([#695](https://github.com/JoniBach/rulecad/issues/695), [PR #700](https://github.com/JoniBach/rulecad/pull/700))
- Before: a fake `git` in the workspace, or hooks in its git settings, ran with the user's rights.
- Now: cad runs programs only from outside the workspace, with git's workspace hooks switched off.
- How it is known: 4 tests fail on the old code; review and attack found four more routes, all closed; release 4's
  check set seven traps, and cad ran none.

### 2. Checks and results that can be trusted

**89 of 97 issues closed**, including all 30 high. The 89 reached npm in releases 1 to 9.

- **Fixings:** recommended torques stay at or below half of the thread's stripping load as the kit estimates it.
- **Strength:** stress is read at the part's surface, and coarse meshes are warned about.
- **Frames and machines:** frames that tip fail; a declared load's mass counts in the joint, link, carriage and motor
  checks.
- **Nothing stale:** a cached build is used only while every file it imports is unchanged.

**Stress figures erred on the unsafe side** ([#368](https://github.com/JoniBach/rulecad/issues/368),
[PR #558](https://github.com/JoniBach/rulecad/pull/558))
- Before: bending stress read 27 to 30% low at the recommended mesh, with no warning.
- Now: a test holds it within 2% of beam theory; the reviewer's own probes came within 1.5 to 3.7%.
- How it is known: tests that fail on the old code; a review that found and fixed four problems in the first version.

**A frame that topples passed** ([#363](https://github.com/JoniBach/rulecad/issues/363),
[PR #601](https://github.com/JoniBach/rulecad/pull/601))
- Before: a 200 x 200 x 940 mm frame, which a 2.4 N push topples, passed a check at 20 N.
- Now: a new check fails it and names the feet it tips over; the starter offers only sizes that stand.
- How it is known: tests that fail on the old code; the review caught that the kit's own examples now failed.

Neither of these two was tried from a fresh install.

### 3. Steadier to build on

**49 of 132 issues closed**, including all 12 high. Most of what is open is tidying (29) and documents (14).

- **Wiring and motors:** boards and machines are wired and driven the right way.
- **Builds:** designs that crashed now build; a sweep checks every example.
- **Inputs:** a missing or impossible size is refused by name.
- **Speed and CI:** print checks are faster, for example 150.8 s to about 0.9 s on one machine
  ([#512](https://github.com/JoniBach/rulecad/issues/512)); tests are split, formatted and linted.

**A missing size passed every limit** ([#531](https://github.com/JoniBach/rulecad/issues/531),
[PR #801](https://github.com/JoniBach/rulecad/pull/801))
- Before: a flexure size left out gave NaN, which passes every limit check.
- Now: the model refuses it and names the size.
- How it is known: 11 of 13 tests fail on the old code; release 9's check ran old and new versions side by side.

## The evidence in figures

| Measure | Before | Now |
|---|---|---|
| Tests per platform, each change | 865 | 2,534 |
| Test declarations | 818 | 2,061 |
| Green run on main | 82.8 min | 30.8 min |
| Main green, first attempt | 76 or 77 of 97 | 151 of 175 |
| Workflow files | 3 | 6 |
| Actions pinned, all workflows | 0 of 22 | 42 of 42 |
| Format and lint in CI | none | both |
| Critical and high open | 47 | 0 |

- "Before" is main on 28 November just after the first merge, a CI-only change, and before any library fix; "now" is
  14 December. "Main green" compares November before the work with the work; one November run was rerun.
- Run times are one run each. Most of the gain comes from three parallel parts per platform, dropping Node 20
  and moving the 33 slowest tests to a nightly run. Over many runs the median fell from 72 to 44 minutes,
  queueing included.
- The 47 are the review's own critical and high issues; the 12 high issues found during the work are also closed.
- The last red run on main was on 1 December; 13 runs since then passed only after a rerun. Two merges broke main (a
  lint error, two frame tests); both were put right within a day.

Issues closed by end of day (UTC): 14 on 28 November, 92 by 1 December, 144 by 6 December, 177 by
12 December and 181 by 13 December.

Work stopped for usage limits from 1 December (17:05 UTC) to 4 December (03:00) and from 6 December (about 21:45) to
11 December, with a pause for the owner's recap on 5 December.

## Releases

| Release | Versions | Fresh-install check |
|---|---|---|
| 1, 29 Nov | 13, cad 0.8.0 | problems |
| 2, 30 Nov | 21, cad 0.9.0 | good |
| 3, 1 Dec | 13, cad 0.10.0 | good |
| 4, 5 Dec | 15, cad 0.11.0 | good |
| 5, 6 Dec | 9, cad 0.12.0 | good |
| 6, 6 Dec | 14, cad 0.13.0 | good |
| 7, 12 Dec | 16, cad 0.14.0 | good |
| 8, 12 Dec | 3, cad 0.15.0 | good |
| 9, 14 Dec | 4, cad 0.16.0 | good |

- "Good" means the release caused no fault. Release 6's check found older faults:
  [#762](https://github.com/JoniBach/rulecad/issues/762), fixed in release 7, and
  [#763](https://github.com/JoniBach/rulecad/issues/763), open. Release 7 was published with
  [#792](https://github.com/JoniBach/rulecad/issues/792) known; release 8 fixed it.
- Release 1 came from a commit one merge later; [PR #599](https://github.com/JoniBach/rulecad/pull/599) fixed the
  publishing, and the change log was corrected.
- In all nine, the publish run's last step needed a rerun while npm caught up; for release 6 the rerun came five days
  later.

## How each change is checked

Three kinds of evidence are kept apart:

1. **A test that fails without the change.** The records of 158 of the 181 closed tickets say so; for the other 23
   it is not established. These are the agents' own records, not a CI run of the old code.
2. **An independent review or attack round.** All 181 closed tickets were reviewed. 160 of 182 reviews found and
   corrected at least one problem before the merge: 370 problems in all. 30 tickets had an attack round: 386
   attempts, 246 held, 88 recorded as working, 52 not classed; 26 of the 30 needed fixes.
3. **A check from a fresh install.** One per release. 19 of the 43 closed safety issues are named in at least one
   check; 9 of the 89 results issues were tried by name; the rest were not counted.

Two examples of faults caught before a merge:

- **Publishing that failed open** ([#343](https://github.com/JoniBach/rulecad/issues/343),
  [PR #557](https://github.com/JoniBach/rulecad/pull/557)): the reviewer found that a failed web request left
  publishing allowed, so an untested commit could publish. It was fixed and is now tested.
- **Four attack rounds on one fix** ([#762](https://github.com/JoniBach/rulecad/issues/762)): the second round found
  2 ways in (4 attempts worked); the third found 2 more, both already present on main before the change. The fourth
  found a related route, which became [#792](https://github.com/JoniBach/rulecad/issues/792), fixed by
  [PR #794](https://github.com/JoniBach/rulecad/pull/794) and confirmed from a fresh install in release 8.

A reviewer's or attacker's own correction was not, as a rule, checked by a further round; CI then ran on it. Two
process errors are recorded (a duplicate run, a needless hold on a fix); both were put right.

## Open work and known limits

- **116 issues are open:** the largest groups are clean code (26), follow-ups found during the work (23),
  robustness (19), and the front door and structure for a front end (15 each).
- **CI hangs:** a test part hung five times in two days, four times in the board-sandbox tests.
  [PR #810](https://github.com/JoniBach/rulecad/pull/810) now stops and names a hung file, but a hang still fails the
  run until rerun; the cause is unknown and [#798](https://github.com/JoniBach/rulecad/issues/798) stays open.
- **Branch protection is off:** only the merge process waits for green checks. Turning protection on needs the owner.
- **Upgrading:** a design that passed can fail after an upgrade; for example PLA is now read at 35 MPa, so torques and
  margins are about 10% lower. Each package's change log says what changed.
- **Remainders:**
  - a model link near the size limit still takes minutes to write;
  - surface stress does not settle at sharp inside corners (whether this is tracked is not established);
  - after [#663](https://github.com/JoniBach/rulecad/issues/663), a design can still reach Node's module loader through
    an allowed package; only the read list then limits it;
  - after [#758](https://github.com/JoniBach/rulecad/issues/758), stress-limited parts come out much heavier (43% to
    69% volume in one test); the force-at-limit report still reads the centre peak.
- **User-facing open issues:**
  - six packages ship no change log ([#763](https://github.com/JoniBach/rulecad/issues/763));
  - a board part with oval pads can be written to KiCad as NaN ([#805](https://github.com/JoniBach/rulecad/issues/805));
  - holes meeting inside a beam from two faces still pass ([#588](https://github.com/JoniBach/rulecad/issues/588));
  - the flexure frame check loads the frame where a push does not bear
    ([#806](https://github.com/JoniBach/rulecad/issues/806));
  - dependency advisories are not yet watched ([#455](https://github.com/JoniBach/rulecad/issues/455));
  - installing pcb still brings unneeded libraries ([#456](https://github.com/JoniBach/rulecad/issues/456)).
- **Follow-ups:** reviewers noted 512; 83 new issues came from the work. Whether all were sorted is not established.
  Eight from the last batch are not yet issues, among them that cad starts git with no time limit.
- **Limits of the evidence:**
  - the review, reviews and attacks were made by automated agents, not an outside party;
  - no outside user has reported on the changes yet;
  - no printed part or built board was tested in this work;
  - no test coverage figures exist;
  - most fixes were not tried from a fresh install.

## Next

The 85 medium issues start on 18 December, when the weekly allowance of the automated agents resets. First come
those where a check can give a wrong result (flexures, pcb, fea, frames, fixings, topopt, gears), then the cad
command, the repository and CI, and the documents. The 31 low issues follow. Medium work pauses at 70% of a week's
allowance, all work at 80%.

## Glossary

- **Agent (automated agent):** a program that writes, reviews or attacks a change under the owner's rules.
- **Attack round:** a separate agent tries to break a fix, for example to escape the sandbox again.
- **Branch protection:** a GitHub setting that blocks merging into a branch until its checks pass.
- **Cache:** saved builds of designs, reused while nothing they depend on has changed.
- **cad:** the kit's command-line tool, which builds, checks and exports designs.
- **Change log:** a package's list of what changed in each version.
- **CI (continuous integration):** the tests GitHub runs on every change, here on Linux, Windows and macOS.
- **Critical, high, medium, low:** the priority given to each issue.
- **False pass:** a check that passes a design it should fail.
- **fea:** the kit's finite-element package, which works out stress and bending in a part.
- **Fixings:** the kit's package for screws, nuts and holes.
- **Flexure:** a part that moves by bending rather than by a hinge; also the kit's package for them.
- **Format and lint:** automatic checks of code layout and of common coding mistakes.
- **Frames:** the kit's package for frames built from beams.
- **Fresh-install check:** installing the published packages in an empty folder, as a new user would, and trying the
  fixes there.
- **Front door / front end:** a newcomer's first steps with the kit; a program, such as a graphical one, that calls
  the kit's checks directly.
- **Gears:** the kit's package for gears and gearboxes.
- **Git, hooks:** the version-control program cad uses; hooks are scripts git runs on its own at set moments.
- **Green run:** a CI run in which every test passed.
- **Independent review:** a second agent, who did not write the change, checks it and corrects what is short.
- **Issue / pull request:** a recorded task on GitHub / a proposed change to the code, merged once checked.
- **KiCad:** a common program for circuit board layout and manufacture files.
- **Main:** the repository's main line of code, from which releases are made.
- **Mesh:** a part described as many small triangles or cells.
- **Model link:** a web address that carries a design so others can view it.
- **N, MPa:** newtons, a unit of force; megapascals, a unit of stress.
- **NaN:** "not a number", a value that slips past numeric limit checks.
- **npm:** the public registry where JavaScript packages are published.
- **Owner:** the person who maintains rulecad and set the work's order and rules.
- **pcb:** the kit's package for circuit boards.
- **Pinned action:** a CI building block fixed to one exact version, so it cannot change unseen.
- **PLA:** a common plastic for 3D printing.
- **Sandbox:** a separate process in which a design cannot write files or start programs and reads only its own
  project and the allowed packages. On Node 25 and later Node itself shuts the network; before that, the kit's own
  code does. It is a guard, not a guarantee: the kit still advises running only designs you trust.
- **Starter:** `npm create rulecad`, which makes a new workspace.
- **Stripping load:** the force at which a screw tears out its thread.
- **Test declaration:** one test written in the code; a declaration can run more than once.
- **topopt:** the kit's package that shapes a part to carry its load with the least material.
- **Trust:** the user's choice, with `cad trust`, to let a workspace's code run outside the sandbox.
- **Usage allowance:** the weekly amount of work the automated agents may do.
- **Workflow file:** a file that tells GitHub which CI jobs to run.
- **Workspace:** a folder of designs that cad works on; it may be cloned from someone else.

## Sources

- Tracking issue: [#336](https://github.com/JoniBach/rulecad/issues/336)
- The review the work began from: [In-depth review of 27 November 2026](In-depth-review-2026-11-27) and its
  [code quality note](Code-quality-note-2026-11-28), both on this wiki
- Releases: [the releases page](https://github.com/JoniBach/rulecad/releases)
- Packages: [@rulecad/cad](https://www.npmjs.com/package/@rulecad/cad),
  [create-rulecad](https://www.npmjs.com/package/create-rulecad),
  [@rulecad/flexures](https://www.npmjs.com/package/@rulecad/flexures),
  [@rulecad/pcb](https://www.npmjs.com/package/@rulecad/pcb)
- Release pull requests: [#574](https://github.com/JoniBach/rulecad/pull/574),
  [#659](https://github.com/JoniBach/rulecad/pull/659), [#682](https://github.com/JoniBach/rulecad/pull/682),
  [#701](https://github.com/JoniBach/rulecad/pull/701), [#723](https://github.com/JoniBach/rulecad/pull/723),
  [#744](https://github.com/JoniBach/rulecad/pull/744), [#793](https://github.com/JoniBach/rulecad/pull/793),
  [#797](https://github.com/JoniBach/rulecad/pull/797), [#811](https://github.com/JoniBach/rulecad/pull/811)
- Other issues and pull requests: those linked in the text.
- Counts: GitHub issue labels (review-2026-11, priority, security) and milestones, the repository's history from
  28 November to 14 December ("before" is main just after the first merge,
  [PR #551](https://github.com/JoniBach/rulecad/pull/551)), CI job logs and `npm view`, all read on
  14 December 2026.
- The project's working records: the November review (report, findings and tickets), and the hardening log with,
  for each ticket, the implementer's record, the independent review, any attack round, the merge record, and for each
  release the release record and the fresh-install check.
