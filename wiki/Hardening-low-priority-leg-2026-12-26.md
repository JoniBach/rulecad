# rulecad hardening: the low-priority issues, 24 to 26 December 2026

rulecad is an open kit for designing printable parts, mechanisms and circuit boards in code, with checks that judge each
design. It is published as 21 packages on npm. This page covers the third leg of the hardening that followed the review
of November 2026: the low-priority issues. It follows the
[retrospective on the medium issues](Hardening-mediums-retrospective-2026-12-25). Counts were taken from GitHub on 26
December 2026, between 01:05 and 03:05 UTC.

## In short

- **45 of the 56 low issues open at the start are closed**: 37 on 25 December and 8 on 26 December. With 5 closed
  earlier, that is 50 of 61 low issues and 322 of 334 review issues.
- **11 stay open:** 7 wait for the owner (#651 for more work too), 2 for makers' data, 1 for a timing and 1 for a count.
- **25 pull requests, all merged**, in 15 h 27 min: from 09:55 UTC on 25 December to 01:22 UTC on 26 December. Opening
  to merge took 8 h 25 min at the median, against 2.0 hours in the medium leg.
- **Checked before each merge:** all 25 record a test seen to fail without the change and an independent review; 24
  reviews fixed or added something.
- **Most merges did not wait for macOS:** 11 merged with the whole `test` check green, 4 with macOS parts that found no
  machine, 10 before `tests` had run. None merged with a failed job.
- **No merge had a finished test run on main for 13 h 45 min** on 25 December. Main's newest commit, with all 25 merges
  in it, passed on every platform at 02:48 UTC on 26 December.
- **For the owner:** 21 decisions, and 82 follow-ups not yet issues. 170 change notes wait for release 15; 6 say a
  printed size moves.

## The work

Of 61 low issues, 5 were closed before this leg and 56 were open at 20:00 UTC on 24 December. The lead session grouped
the 56 into 24 batches: 23 made a pull request each, and one (#511) made none. (Its notes count 57 and 25, with the last
medium issue and its [PR #974](https://github.com/JoniBach/rulecad/pull/974), covered on the mediums page.) Two more
pull requests mended faults met on the way: [PR #990](https://github.com/JoniBach/rulecad/pull/990), an fea timing
fault, and [PR #991](https://github.com/JoniBach/rulecad/pull/991), the quick job's time limit.

14 batches merged with every issue closed (36 issues), 5 with one left open each (9 closed), 4 with none closed (5
open), and #511's made no pull request: 45 closed, 11 open.

How a change got to main:

1. One to five related issues made one batch and one pull request.
2. An implementing agent wrote a test, saw it fail on the old code, then made the change.
3. An independent reviewing agent corrected what was short and labelled it `lead-merge`: 24 minutes after opening
   (median, 20 opened on 25 December).
4. CI ran. A branch in conflict with main took a merge of main, never a rebase.
5. The lead session merged it as one commit: 6 h 26 min after the label was first put on (median).

The lead session ran the leg in two parallel runs (the lead's session notes). The first, on the evening of 24 December,
ran about eight batches at once; a usage limit stopped it after about 80 minutes. GitHub then shows no pull request
opened, labelled or merged for 10 h 51 min. The second ran five at a time: 45 agents, none failed.

## What has improved

### 1. Checks and results that can be trusted

**9 pull requests, 13 issues closed.**

- **Drawings:** `r="5mm"` plots as 5 mm, not 18.9 mm ([#548](https://github.com/JoniBach/rulecad/issues/548)).
- **Frames:** two holes that meet inside a beam now fail, and the finding names both
  ([#588](https://github.com/JoniBach/rulecad/issues/588), [PR #971](https://github.com/JoniBach/rulecad/pull/971)).

### 2. The cad command, its messages and names

**7 pull requests, 15 issues closed.**

- **Bad input:** `cad match`, `import-kle`, `kit`, `plates` and `order` refuse it in plain words; `cad compare --set`
  names its own picture ([#542](https://github.com/JoniBach/rulecad/issues/542)).
- **Stalls:** a stalled git or syntax check now hits a time limit, and cad names it
  ([#812](https://github.com/JoniBach/rulecad/issues/812), [PR #975](https://github.com/JoniBach/rulecad/pull/975)).

### 3. Speed, tests, CI and documents

**9 pull requests, 17 issues closed.**

- **Gears:** a 20-tooth rack is 1,934 polygons, not 14,208 ([#881](https://github.com/JoniBach/rulecad/issues/881)).
- **CI:** a pull request runs only the quick files on macOS and Windows: 17 jobs, not 21
  ([PR #987](https://github.com/JoniBach/rulecad/pull/987)). A fault there in one of 121 slower files now shows only
  after the merge.
- **Guides:** a test replays three guides from an empty folder; it found wrong figures, such as 35 screws for 33
  ([#656](https://github.com/JoniBach/rulecad/issues/656)).

**Checking the bench launcher took 2.76 GB** ([#809](https://github.com/JoniBach/rulecad/issues/809),
[PR #985](https://github.com/JoniBach/rulecad/pull/985))
- Before: 2.76 GB of memory and 20 min 9 s of processor time. Now: 0.88 GB and 7 min 36 s, with the same findings, byte
  for byte.
- How it is known: 3 of 4 new tests fail on main's code; the reviewer measured it again.

## What was not done, and why

Seven wait for the owner: five issues say so themselves (#511, #545, #546, #646, #655); the agents left two more (#651,
#871). Two need makers' tables the session's network could not open. Two need a machine, or runs, that come only after
the merge. Bracketed numbers are the decisions below.

| Issue | Pull request | What is left | Waits for |
|---|---|---|---|
| #511 | none | widening what a design may import | the owner (1) |
| #545 | #973 | a screw's reach; a threaded hole's default | the owner (2, 3) |
| #546 | #971 | a panel's bow between its clips | the owner (5) |
| #549 | none | 58 rule-set warnings (the issue says 59) | makers' data; the owner (7) |
| #550 | #970 | 15 key sizes, their lookup and a test; five units cad takes for slips | makers' data (21) |
| #646 | #989 | `frame.tip` on a brief push | the owner (4) |
| #651 | #976 | a robust run at every volume; the plain inverter; macOS and Windows trials | work; the owner (8, 9) |
| #655 | #987 | a ruleset, a label, a second measurement | the owner (15, 16, 20) |
| #871 | none | a part's box in the KiCad files | the owner (6) |
| #878 | #986 | ten Windows runs in a row | a count (19) |
| #879 | #985 | a build from nothing timed on the reference Mac | a measurement (18) |

One closed issue has no cause found: the test of [#654](https://github.com/JoniBach/rulecad/issues/654) failed once,
then passed 50 of 50 runs; a guard was added. Three more fall short of their own words. #880: the size comparison was
not finished for the guitar hanger. #881: a worm's thread moves up to 0.03 mm, where the issue allows 0.01 mm. #548: the
solver still misses 2 of 360,000 targets.

## Decisions for the owner

21 questions: 14 choices, 3 actions on GitHub, 4 measurements or counts. Each takes a number and a letter.

**Choices**

1. **May a design import more than the sandbox's seven packages?**
   ([#511](https://github.com/JoniBach/rulecad/issues/511)) (a) Any kit package that uses no Node module. (b) Also
   outside packages a workspace names, after `cad trust`. (c) Neither.
2. **Should a screw reach two pitches past its nut?** ([#545](https://github.com/JoniBach/rulecad/issues/545)) (a) Yes,
   with a source for the figure. (b) No: it may end flush.
3. **Should a threaded hole be drawn for a bought screw by default?** (#545) (a) Yes: 0.1 mm looser on the radius. (b)
   No: keep the printed screw.
4. **On a brief push, what should `frame.tip` give?** ([#646](https://github.com/JoniBach/rulecad/issues/646)) (a) A
   warning. (b) Nothing.
5. **What limits a panel's bow between its clips?** ([#546](https://github.com/JoniBach/rulecad/issues/546)) (a) A
   fraction of the span. (b) A figure in millimetres.
6. **Make a new thin-module board now, so that a part's box holds its largest pad?**
   ([#871](https://github.com/JoniBach/rulecad/issues/871)) (a) Yes. (b) At the next board release.
7. **When a kit rule set warns, what then?** ([#549](https://github.com/JoniBach/rulecad/issues/549)) (a) Correct the
   figure. (b) Record the deviation. (c) Judge set by set. Each needs makers' sheets and three slot nuts measured.
8. **Is the README's record of why the plain inverter cannot be held enough?**
   ([#651](https://github.com/JoniBach/rulecad/issues/651)) (a) Yes. (b) No: create DECISIONS.md, as the reviewer asked
   before the merge. #651 stays open either way.
9. **Should a robust mechanism have more than 300 steps by default?** (#651) (a) No; runs took 238 to 298. (b) Yes. (c)
   Also make `robust` the default.
10. **Is `cad compare --set` to stay?** (#542) (a) Keep it, as [PR #972](https://github.com/JoniBach/rulecad/pull/972)
    did. (b) Refuse it.
11. **Is "under half" the right share of bare numbers in the examples?**
    ([#544](https://github.com/JoniBach/rulecad/issues/544)) (a) Yes. (b) A tighter figure. The issue also asks for
    sources for the owner's own figures.
12. **Should each part of a model link have its own grid?** ([#547](https://github.com/JoniBach/rulecad/issues/547)) (a)
    No. (b) Yes: open an issue; the link format changes.
13. **How should the quick job get back under ten minutes?** (PR #991) (a) Two jobs side by side. (b) Fewer quick files.
    (c) Leave it.
14. **Commit lines and pull request footers name the tool that wrote them, against the rule. What now?** (a) Leave them.
    (b) Change them from now on.

**Actions on GitHub**

15. **Add a ruleset on main** requiring the `tests` check and an up-to-date branch?
    ([#655](https://github.com/JoniBach/rulecad/issues/655)) There is none. (a) Yes. (b) Not now.
16. **Create the three labels** the documents name: `every platform`, `no change note`, `no size change`? (a) Yes. (b)
    Not now.
17. **Open the five library-limit issues** in
    [examples/LIMITS.md](https://github.com/JoniBach/rulecad/blob/main/examples/LIMITS.md) as written?
    ([#543](https://github.com/JoniBach/rulecad/issues/543)) (a) Yes. (b) Not until I have read them.

**Measurements and counts**

18. **Time a build from nothing of the in-line launcher on the reference Mac?**
    ([#879](https://github.com/JoniBach/rulecad/issues/879)) The goal is under 8 minutes. (a) Yes. (b) Not now.
19. **Close #878?** ([#878](https://github.com/JoniBach/rulecad/issues/878)) The ten runs on main from PR #974's merge
    to PR #984's passed every Windows part; none of the 30 logs has a failed test. (a) Yes. (b) Not yet.
20. **Measure the queue waits again on 1 January 2027**, a week after PR #987? (#655) (a) Yes. (b) No.
21. **May a session that can open the key tables finish #550?** ([#550](https://github.com/JoniBach/rulecad/issues/550))
    (a) Yes. (b) Leave it open.

## Follow-ups not yet issues

**Added on 27 December:** all 82 have since been checked. What became of each is on
[the follow-ups page](Hardening-follow-ups-2026-12-27).

The agents left 82; none is an issue yet. 14 were found still on main; the rest are as reported. About 30 can be found
in the pull requests' texts; the others are only in records off GitHub. Bracketed numbers are pull requests.

**Repository, CI and tests (25)**

- [PR #966](https://github.com/JoniBach/rulecad/pull/966), scripts: three scripts' npm calls lack time limits; a hung
  npm ends the releases job badly; two example scripts compare paths as written; the publish plan cannot find npm on
  Windows.
- PR #966, tests: a findings test fails after a site build; path filters miss `scripts/started.mjs`; a test says "five
  rules" of six.
- [PR #986](https://github.com/JoniBach/rulecad/pull/986): documents overstate the quadruped checks' time; one test is
  slow on Windows; a stopped run leaves cad's folders; some time-table rows are unchecked.
- [PR #972](https://github.com/JoniBach/rulecad/pull/972), PR #983: three time-table rows are estimates; two tests each
  build the docs.
- One each: `npm install` and `kicad-cli` lack time limits (#975); `dimension-diff.mjs --help` starts a full run (#980);
  the `dimensions` job is costly (#987).
- One each: older browser tests can fail when busy (#969); a gear test fails under a hidden folder (#988); the
  plain-error lint covers three packages (#974); four functions stay too complex (#984); issues ask for a patch where
  policy says minor (#968); #511's text is stale.
- Notes alone: a test skips out-of-date Windows checks; PR #990's tests reach into worker messages; an overlong line in
  the frames guide.

**The cad command (22)**

- PR #972: `cad plates` overwrites a hand-made assembly; `cad plot --tol` is unchecked; `cad animate` omits a gait's
  failing findings; `project.json` is not held to its schema.
- [PR #982](https://github.com/JoniBach/rulecad/pull/982): a hyphened item in a component reads as a subtraction; two
  places omit the printer's name; one message misleads; `cad remove` misses some readers.
- [PR #989](https://github.com/JoniBach/rulecad/pull/989): `beam.creep` still reads brief loads; `frame.size` gives the
  figures as tried; a joint's load cannot be marked brief; sizing does not try the next profile.
- PR #988: a nut on a flat face can read as an overlap; a castor bolt's load is only a note; no real castor has a rule
  set.
- One each: two files match a refusal's text (#974); a printed fixing is judged in the wrong plastic (#983); "(raise
  steps)" shows where more do not help (#976).
- One each: a comment gives an old build time (#985); a program can outlast its time limit (#975); a failed fetch of a
  large Gist reads as "this isn't a model link" (#979).
- Notes alone: Windows refuses a path differing only in capitals.

**The packages (35)**

- flexures, PR #968: `report()` drops a model's findings; a snap pin's friction lacks a warning; a jam's `reached`
  misreads; the hand's spring has no cap; an impossible crank gets an answer.
- flexures, PR #985: a small memory leak remains; the larger is in the geometry library.
- topopt, PR #976: other runs still stop on a two-end comparison; one method gives up early; `barelyMoves` misses a
  small travel; a stress-limited robust mechanism still varies.
- pcb, [PR #967](https://github.com/JoniBach/rulecad/pull/967): schematic rows are chip-sized; `leastCopper` misreads an
  L-shaped pad; a slot's break-out depth is approximate; install counts are unchecked.
- fea, PR #980: big set-ups use one thread; `padFor` uses an old estimate; a speed table is old.
- gears, PR #984: two functions branch on a kind's name; a second rail-set lookup; bores always have 48 points.
- frames, PR #971: two files say "times under"; a sweep skipped some profiles.
- robots, [PR #978](https://github.com/JoniBach/rulecad/pull/978): the solver refuses one kind of start; nested and
  hidden SVG shapes are misread; a guide sentence contradicts itself.
- Codes: many packages throw plain errors (#974); two throw a raw TypeError (#974); model-link's older refusals have no
  code (#979).
- printcheck, [PR #981](https://github.com/JoniBach/rulecad/pull/981): a stray bit just above a part no longer warns;
  two functions still judge at 0.42 mm.
- examples, [PR #977](https://github.com/JoniBach/rulecad/pull/977): designs still type figures a rule set holds; one
  more bare number fails a guard.
- One each: a viewer step button can do nothing (#969); plates under rings are still 96-sided (notes alone).

## What went wrong

1. **A usage limit stopped the first run** (the lead's session notes). Five pull requests waited 11.0 to 11.6 hours for
   review, and six batches restarted from interrupted work (the run record).
2. **Batches conflicted.** 21 merges of main went into 9 branches; 16 had conflicts, 8 in the table of test times. When
   [PR #986](https://github.com/JoniBach/rulecad/pull/986) replaced that table, 6 of the 9 open pull requests conflicted
   in it.
3. **The CI queue.** At most 20 jobs ran at once, 5 on macOS; 288 waited at the worst, at 13:16 UTC.
4. **macOS jobs waited for hours.** Of 158 macOS test jobs of 25 December that waited for a machine, 83 never got one:
   66 were cancelled with their run and 17 alone, after up to 4 h 44 min. 13 pull requests merged without all their
   macOS parts.
5. **No merge had a finished test run on main from 09:55 to 23:40 UTC.** The lead cancelled 15 of main's runs to free
   the queue (the lead's session notes), 13 together at about 18:03 UTC. The first four merges had passed on Linux and
   Windows first; the ten from PR #971 to PR #986 had no Linux test part finish on main before PR #974's run. Four later
   runs show as failed, though no job failed.
6. **The quick job hit its 10-minute limit four times**, with no failed test in any log. PR #977 waited 7 h 50 min for a
   passing run. PR #991 raised the limit to 20 minutes; its review put the lead's count of passing runs right.
7. **An issue was closed by mistake.** PR #970's merge closed #550, which it did only in part; the likely cause is its
   words "does not close #550". It was reopened 89 seconds later.
8. **A test that fails now and then was not chased, again.** An fea thread test failed main on 23 December and PR #974
   on 25 December, before PR #990 found the cause.
9. **8 pull requests had a job fail for a fault of their own.** Three faults could show only on Windows (#975, #976,
   #984). One documents guard failed #972, #989 and PR #974. Four pull requests had the merge label taken off and put
   back.
10. **A wrong figure outlived the pull request that checked it.** The frames guide has said 2.2 kg since 29 November;
    cad reports 2.1 kg. PR #977's text and review say the guide matched cad. PR #983's replay put it right 1 h 38 min
    after PR #977 merged.
11. **The rule PR #987 wrote was not kept.**
    [CONTRIBUTING.md](https://github.com/JoniBach/rulecad/blob/main/CONTRIBUTING.md) now says to merge only when `tests`
    has passed on the current main. The nine merges after it were 2 to 6 commits behind; PR #987 itself merged before
    its new macOS job had run.
12. **The record is thin.** 10 of the 11 open issues do not say what is left. The tracking issue's last note is from 21
    December.
13. **The lead's own tools** (the lead's session notes): the permission check refused a merge of PR #979 before its
    `tests` verdict until the owner approved it; a watcher script misread a run; the wiki cannot be pushed.

Where GitHub differs from the lead's session notes, GitHub is used. Main first went green at 23:40 UTC, not about 00:15.
Its runs were not cancelled one by one while queued: 13 went together, and eight had jobs done or running. Ten merges
came before `tests` ran, not nine. The macOS slow tests never ran on five of seven merges noted as fully green, and
found no machine for PR #966 twice, not three times. PR #973 waited for its `tests` job, not for macOS. Two of seven
conflicts after PR #986 were there already. 235 jobs waited at 18:00 UTC and 87 at 21:00, not about 170. There was one
force-push (PR #990), not none. The run record lists #651 as done; it is open.

## What we would do differently, and what was learned

- **The review earns its place, and so does Windows.** 24 of 25 reviews changed something; Windows CI then found three
  faults Linux could not show.
- **Do not let every batch edit one table.** Change a shared table once, before the batches start.
- **Open no more batches than the queue can take.** Writing and review took minutes; waiting took hours.
- **Look before cancelling** a run on main: one needed only its verdict.
- **Write "Part of", never "does not close"**, and write what is left on the issue.

## The evidence in figures

| Measure | After [PR #965](https://github.com/JoniBach/rulecad/pull/965), 24 December | After PR #983, 26 December |
|---|---|---|
| Low issues closed | 5 of 61 | 50 of 61 |
| Test files | 509 | 596 |
| Tests on Linux, each change | 3,607 | 3,959 |

- 5 of the 87 new test files are PR #974's. The mediums page gave 510 files for 24 December; the test script lists 509.
- 3,959 is the count on every platform on
  [main's newest run](https://github.com/JoniBach/rulecad/actions/runs/51876983636).
- The 25 pull requests added 18,772 lines and removed 4,282. The median changed 729 lines; CONTRIBUTING.md asks for a
  few hundred.

## Waiting for release 15

**Added after the counts:** release 15 went out later the same day. [PR #992](https://github.com/JoniBach/rulecad/pull/992)
merged at 04:00 UTC on 26 December with every check green, main's run on it passed on every platform, and all 21
packages were on npm by 04:52 UTC, each with its GitHub Release. A new workspace made from npm checked clean. The rest
of this section is as it stood at 03:05 UTC.

npm holds release 14, with cad at 0.20.0. Nothing of this leg is published.

- **170 change notes wait:** 47 minor and 123 patch. 73 are this leg's; 97 are the medium leg's.
- **Every package has notes.** [PR #992](https://github.com/JoniBach/rulecad/pull/992), opened at 02:52 UTC on 26
  December and not merged at 03:05 UTC, gives 18 packages a minor and 3 a patch; cad becomes 0.21.0.
- **Publishing needs a green run on main.** The newest commit has had one since 02:48 UTC on 26 December.
- **Checked:** PR #978's notes are patches, though drawings plot at another size. In PR #992 both packages they are
  in, cad and robots, go out as minors on other notes.

6 notes, from 4 pull requests, say a printed size moves: PR #968 (flexures), PR #973 (fixings), PR #976 (topopt: every
optimised mechanism comes out as another layout) and PR #984 (gears and two others).

## How each change is checked

Both counts are from the pull requests' own records, not a CI run of the old code.

1. **A test that fails without the change.** All 25 record one. PR #990's fails only with the old order put back by
   hand; PR #987 and PR #991 changed an existing guard.
2. **An independent review.** All 25 record one. 24 fixed or added something, 2 of them only a note or words; 22 list 64
   things put right. Two had a second review. No attack round is recorded, and no release was there to check from a
   fresh install.

The basis of each merge, from the jobs of its last commit:

| Basis at the merge | Count | Pull requests |
|---|---|---|
| Every job of the `test` check green | 11 | #966, #968, #971, #972, #975, #976, #977, #983, #984, #988, #990 |
| `tests` passed; macOS parts without a machine | 4 | #967, #969, #970, #991 |
| Linux and Windows green; macOS not finished; `tests` not run | 8 | #978 to #982, #985, #986, #987 |
| `tests` still waiting; every other job ended | 2 | #973 (one macOS part without a machine), #989 |

In the first row, macOS ran only the quick files on #983, #984 and #988. The slow tests, a separate check, ran on 11 of
the 25 last commits. Their macOS job had passed at the merge on 4, found no machine on 5 (#975, #976, #977, #988, #989)
and was waiting on 2 (#966, #986).

In the second row the check is written to pass. Two rules stand side by side:

- **CONTRIBUTING.md** says to merge only when the `tests` check has passed. The last two rows, 10 merges, did not meet
  it; nor did PR #974, on the mediums page.
- **The owner's standing rule** is that macOS does not hold a pull request during a shortage and is checked on main. The
  owner gave leave for nine of the ten, each after a local trial merge (the lead's session notes; not on GitHub). The
  notes record the tenth, PR #989, as fully green.

## Open work and known limits

- **Open issues:** the 11 above; [#798](https://github.com/JoniBach/rulecad/issues/798), a medium kept open to watch for
  a CI hang; and the tracking issue [#336](https://github.com/JoniBach/rulecad/issues/336).
- **macOS on main:** main's newest commit passed, with every file, at 02:48 UTC on 26 December.
- **Not established:** that a usage limit caused the first stop; who cancelled each run or made each commit (GitHub
  shows one account); how much of the macOS wait was GitHub's shortage and how much the repository's own limit; whether
  the test of #651 holds on macOS; whether the guitar hanger moved in #880's size comparison.
- **Limits of the evidence:** the reviewers were automated agents; their measurements were not repeated; no printed part
  was tested.

## Next

The owner's answers come first. Then: file the follow-ups as issues, write what is left on each open issue, and merge
and publish release 15 with a fresh-install check.

## Glossary

Other terms are in the glossaries of the [mediums page](Hardening-mediums-retrospective-2026-12-25#glossary) and the
[progress report](Hardening-progress-report-2026-12-14#glossary).

- **Bare number:** a figure typed into a design that a rule set could hold.
- **Change note; minor, patch:** a file saying what a change does for users, and how far the version moves.
- **Rebase; force-push:** rewriting a branch's history; replacing it on GitHub.
- **Robust mechanism; plain inverter:** one shaped to work when printed a little thick or thin; the test mechanism
  without that.
- **Machine:** a computer GitHub lends for a CI job.
- **Rule set:** a file of figures, such as a material's, that designs read.
- **Ruleset:** GitHub's setting for rules on a branch.
- **Run record:** the lead session's file of the agents' reports.
- **Usage limit:** where the agents' allowance of work runs out.

## Sources

- Tracking issue #336, the mediums retrospective and the
  [progress report to 14 December 2026](Hardening-progress-report-2026-12-14).
- Rules: CONTRIBUTING.md and
  [the test workflow](https://github.com/JoniBach/rulecad/blob/main/.github/workflows/test.yml).
- Counts: GitHub's issues, pull requests #966 to #992, CI runs, jobs and logs, the repository, and `npm view`, all read
  on 26 December 2026.
- The lead's session notes, the run record and the record of the first run. None is on GitHub. They are the only source
  for the usage limit, the owner's rule and leave, the trial merges, who cancelled runs and most of the follow-ups.
