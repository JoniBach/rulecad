# rulecad hardening: the follow-ups, 27 December 2026

rulecad is an open kit for designing printable parts, mechanisms and circuit boards in code, with checks that judge each
design. While the issues of the November 2026 review were being closed, the agents doing the work noticed further faults
and loose ends that were never made issues: the follow-ups. This page says what became of each. It follows
[the low-priority issues, 24 to 26 December 2026](Hardening-low-priority-leg-2026-12-26). Counts were taken on 27
December 2026, from main at release 15 (`d355aaea`).

## In short

- **135 follow-ups were checked against the code. None is left without an answer.**
- **96 became 76 new issues**, [#995](https://github.com/JoniBach/rulecad/issues/995) to [#1071](https://github.com/JoniBach/rulecad/issues/1071) without [#1012](https://github.com/JoniBach/rulecad/issues/1012): 2 high, 15 medium and 59 low.
- **7 were added to issues that were already open**, and 7 more, which only the owner can do or answer, are gathered in
  one list, [#1012](https://github.com/JoniBach/rulecad/issues/1012).
- **24 need no change**, each with a reason below, and **1 was already fixed**.
- **Two faults are rated high, and release 15 has both.** A part that names its own material is judged in the project's
  plastic ([#995](https://github.com/JoniBach/rulecad/issues/995)). topopt can report a safe push force several times too high ([#996](https://github.com/JoniBach/rulecad/issues/996)). They should be mended
  first.
- **The new issues come to about 390 hours of work by estimate**: 20 for the high ones, 65 for the medium ones and 305 for the
  low ones.

## Where they came from

| Source | Follow-ups |
|---|---|
| The list on the [low-priority page](Hardening-low-priority-leg-2026-12-26#follow-ups-not-yet-issues) | 82 |
| Noticed while writing that page and making release 15, with the five limits in `examples/LIMITS.md` | 18 |
| A second search of the low-priority leg's pull requests and notes | 11 |
| A search of the earlier legs' pull requests, notes and pages | 24 |
| **All** | **135** |

The two searches were made because the first list was gathered by hand. They found 35 more, one of the two high faults
among them ([#996](https://github.com/JoniBach/rulecad/issues/996)).

## What became of them

| Outcome | Follow-ups | Where they are now |
|---|---|---|
| Raised | 96 | 76 new issues: some follow-ups were one piece of work |
| Added to an open issue | 7 | [#546](https://github.com/JoniBach/rulecad/issues/546), [#550](https://github.com/JoniBach/rulecad/issues/550), [#651](https://github.com/JoniBach/rulecad/issues/651), [#879](https://github.com/JoniBach/rulecad/issues/879), and a line on what is left in [#545](https://github.com/JoniBach/rulecad/issues/545) and [#549](https://github.com/JoniBach/rulecad/issues/549) |
| For the owner | 7 | [#1012](https://github.com/JoniBach/rulecad/issues/1012) |
| Not required | 24 | [Listed below](#not-required), with reasons |
| Already fixed | 1 | [Below](#already-fixed) |

The new issues by priority and size:

| Priority | XS | S | M | L | All | Hours |
|---|---|---|---|---|---|---|
| High | 0 | 0 | 2 | 0 | 2 | 20 |
| Medium | 1 | 13 | 0 | 1 | 15 | 65 |
| Low | 14 | 32 | 11 | 2 | 59 | 305 |

XS is under an hour or so, S up to about 6 hours, M a few days at most and L a week or so. The hours are estimates.

The priorities are the review's own:

- **Critical:** lost data, a security hole, or a wrong engineering figure given without warning in a common case. No
  follow-up is rated critical. [#998](https://github.com/JoniBach/rulecad/issues/998) can lose a hand-made file; it is medium because the file must have exactly the
  next plate's name. The owner may rank it higher.
- **High:** a check that passes what it should fail, a wrong result in a plausible case, or a crash on a documented path.
- **Medium:** a fault at an edge, a misleading document, an inconsistency that will hurt users, or an upkeep hazard.
- **Low:** smaller things still worth doing.

## High

| Issue | What is wrong today | Where | Size |
|---|---|---|---|
| [#995](https://github.com/JoniBach/rulecad/issues/995) | A PLA pin in a PETG project can pass a check it should fail, and a part marked aluminium is weighed and listed as a plastic print. | cad | M |
| [#996](https://github.com/JoniBach/rulecad/issues/996) | topopt can report a safe push force several times too high for a mechanism (5.2 times on the README's own example with robust on), because it reads the stress inside the part and not at its surface. | topopt | M |

- **[#995](https://github.com/JoniBach/rulecad/issues/995), a part's own material.** In a project set to PETG, a pin marked as PLA can pass a check it should fail,
  because the check reads PETG's figures. Until it is mended, check a plastic part with the project's material set to
  that part's, then set it back. There is no way round for the weight of a part marked as a metal.
- **[#996](https://github.com/JoniBach/rulecad/issues/996), a mechanism's safe push.** Give topopt a mechanism with a stress or strain limit and it reports the push that
  takes the part to that limit. It reads the stress at the middle of each cell, but a bending bar is most stressed at its
  surface. On the README's own example with `robust` turned on, the force is 5.2 times too high, and in one trial it was
  10.8 times. As the README prints it, without `robust`, the figure errs on the safe side. Until it is mended, do not
  rely on that force. `stress.drawn.judged` is the stress at the part's surface, in MPa, under the push you gave, so the
  safe push is about your push x the limit / that figure, or the reported force if that is smaller. Leave a margin: on
  finer cells the surface stress reads higher still.

## Medium

| Issue | What is wrong today | Where | Size |
|---|---|---|---|
| [#997](https://github.com/JoniBach/rulecad/issues/997) | A guard test reads the viewer's built copies as its own code, so a second local test run fails on a clean main. | repository | XS |
| [#998](https://github.com/JoniBach/rulecad/issues/998) | cad plates replaces a hand-made assembly, or another assembly's plate, that has the name of its next plate, without a word. | cad | S |
| [#999](https://github.com/JoniBach/rulecad/issues/999) | A misspelt field name in project.json, such as `materal` for `material`, passes cad check, which says the files match their schemas and judges the parts for the default plastic or printer. | cad | S |
| [#1000](https://github.com/JoniBach/rulecad/issues/1000) | cad remove takes out variables that the design or another object still reads, and in one form the next check passes with a different shape. | cad | S |
| [#1001](https://github.com/JoniBach/rulecad/issues/1001) | A correct design with M5 or M6 hardware on a part over about 100 mm can fail cad check for a tiny overlap that is the kit's own rounding. | cad | S |
| [#1002](https://github.com/JoniBach/rulecad/issues/1002) | Five packages still refuse bad input with a plain error and no code, and the lint rule against that covers only three packages, so the number keeps growing. | repository | L |
| [#1003](https://github.com/JoniBach/rulecad/issues/1003) | A snap pin's friction is not checked, so NaN or a number in quotes turns a failing pull check into a pass for programs that call the library. | fixings | S |
| [#1004](https://github.com/JoniBach/rulecad/issues/1004) | A mechanism that moves only a little more than its first step did, about a twentieth of what it should, gets no "barely moves" warning. | topopt | S |
| [#1005](https://github.com/JoniBach/rulecad/issues/1005) | On an arm where one joint follows another and has narrower limits, the solver calls about 4 in 10 reachable targets out of reach. | robots | S |
| [#1006](https://github.com/JoniBach/rulecad/issues/1006) | The release script refreshes the lockfile with whatever npm is installed, and under npm 10 that quietly damages it, as happened in the first cut of release 15. | repository | S |
| [#1007](https://github.com/JoniBach/rulecad/issues/1007) | The release script can part a change from its upgrading advice, so the last two releases needed CHANGELOGs reordered by hand to avoid telling upgraders the wrong thing. | repository | S |
| [#1008](https://github.com/JoniBach/rulecad/issues/1008) | When GitHub has no macOS machine, a run with no real failure shows as failed and a release waits until someone re-runs it by hand. | CI | S |
| [#1009](https://github.com/JoniBach/rulecad/issues/1009) | A breakaway support drawn so close that it prints joined to the part passes the print check as one to snip off. | printcheck | S |
| [#1010](https://github.com/JoniBach/rulecad/issues/1010) | The weekly update pull request always fails because it mixes harmless updates with board libraries that must wait for a board release. | CI | S |
| [#1011](https://github.com/JoniBach/rulecad/issues/1011) | A drooping ledge that tapers at both ends passes as a bridge when the edge of the wall under it is drawn in many short pieces. | printcheck | S |

Three of these are for whoever makes the next release: [#1006](https://github.com/JoniBach/rulecad/issues/1006), [#1007](https://github.com/JoniBach/rulecad/issues/1007) and [#1008](https://github.com/JoniBach/rulecad/issues/1008).

## Low

| Issue | What is wrong today | Where | Size |
|---|---|---|---|
| [#1013](https://github.com/JoniBach/rulecad/issues/1013) | When npm cannot be asked, the publish plan calls all 21 packages new, three other npm questions can wait for ever, and a hung npm ends scripts with a stack trace. | repository | S |
| [#1014](https://github.com/JoniBach/rulecad/issues/1014) | A stalled kicad-cli makes a board check wait for ever in silence, and create-rulecad waits for gh the same way. | pcb | S |
| [#1015](https://github.com/JoniBach/rulecad/issues/1015) | Started by a path through a linked folder, the machine senders and the bicycle example print nothing, do nothing and report success. | create-rulecad | XS |
| [#1016](https://github.com/JoniBach/rulecad/issues/1016) | The docs site's workflow does not name most of the scripts and other files the site is built from, so a fix to one of them alone would not reach the site. | CI | XS |
| [#1017](https://github.com/JoniBach/rulecad/issues/1017) | Seven places say the bench quadruped's checks take half an hour when they take about five minutes, and a lint test's title miscounts its rules. | documents | XS |
| [#1018](https://github.com/JoniBach/rulecad/issues/1018) | Stopped test runs leave workspace folders behind, one test can leave a folder inside the repository, and the docs browser test leaves 21 MB on every run. | repository | S |
| [#1019](https://github.com/JoniBach/rulecad/issues/1019) | Test times are filed under helper names, ten rows of the times table are estimates, and the grown-slow warning fires on main for files that have not grown. | CI | S |
| [#1020](https://github.com/JoniBach/rulecad/issues/1020) | Asking the dimension diff script for help starts a full comparison, and a misspelt option can make it compare nothing and still pass. | repository | XS |
| [#1021](https://github.com/JoniBach/rulecad/issues/1021) | On about two pushes in three the dimensions job is stopped at 25 minutes, throws away its unfinished builds and leaves a warning on main. | CI | S |
| [#1022](https://github.com/JoniBach/rulecad/issues/1022) | One cad test fails in a checkout under a dot folder, and another skips two Windows checks for a reason that is no longer true. | cad | S |
| [#1023](https://github.com/JoniBach/rulecad/issues/1023) | The pull request template gives only a short form of the patch-or-minor rule, and ten issues asked for a patch where the policy asks for a minor. | repository | XS |
| [#1024](https://github.com/JoniBach/rulecad/issues/1024) | cad animate draws a gait whose checks fail and exits 0 without a word, and cad plot refuses a bad --tol only after the whole build. | cad | S |
| [#1025](https://github.com/JoniBach/rulecad/issues/1025) | Two places in cad pick a label or a name by searching another package's message for words, so rewording that message would change them. | cad | S |
| [#1026](https://github.com/JoniBach/rulecad/issues/1026) | An expression cannot read a hyphened item inside a component, and both that refusal and the one for an unlisted hyphened rule set do not say what is wrong. | cad | S |
| [#1027](https://github.com/JoniBach/rulecad/issues/1027) | The estimate warning and cad diff do not say which printer a rule is for, and for a pinned release the advice names the wrong printer and can never clear the warning. | cad | S |
| [#1028](https://github.com/JoniBach/rulecad/issues/1028) | A printed beam can fail on creep for a push that lasts a moment, and a load written on a joint cannot be marked as brief. | cad | S |
| [#1029](https://github.com/JoniBach/rulecad/issues/1029) | Frame sizing stops at a design that cannot be written, and leaves the user to take the profile out by hand and size again. | cad | M |
| [#1030](https://github.com/JoniBach/rulecad/issues/1030) | A frame on castors has no mass or height for them, and its shopping list leaves the castors out; the owner is needed to choose which castor. | rules | M |
| [#1031](https://github.com/JoniBach/rulecad/issues/1031) | cad optimise tells every unsettled run to raise its steps, though some robust mechanisms under a limit never settle and get worse with more. | cad | XS |
| [#1032](https://github.com/JoniBach/rulecad/issues/1032) | When GitHub refuses the second request a large model needs, the person is told the link is no model link instead of to try again later. | model-link | XS |
| [#1033](https://github.com/JoniBach/rulecad/issues/1033) | 35 older refusals in model-link have no code, so the model page and cad link tell them apart by matching words in the message. | model-link | S |
| [#1034](https://github.com/JoniBach/rulecad/issues/1034) | Documented pieces of the fixings and frames checks, and topopt's drawing helpers, crash with JavaScript's own error when handed nothing or half an object. | fixings | S |
| [#1035](https://github.com/JoniBach/rulecad/issues/1035) | A snap hook's friction warning shows when its model is read directly but is missing from flexures' report() of the same part. | flexures | XS |
| [#1036](https://github.com/JoniBach/rulecad/issues/1036) | When a lamina joint jams, the check rightly fails, but the force, the distance reached and some beam strains it gives come from a push of hundreds of newtons that no hand could make. | flexures | M |
| [#1037](https://github.com/JoniBach/rulecad/issues/1037) | The limit on a constant-force spring's crank ignores the rest angle, so some cranks that cannot work in the model get wrong figures and some that could work are refused. | flexures | S |
| [#1038](https://github.com/JoniBach/rulecad/issues/1038) | The sweep for holes that meet is done and clean; the one fault it found is that a blind or end-tap frame on MISUMI's 4545 profile is refused with advice that is then refused in turn. | frames | S |
| [#1039](https://github.com/JoniBach/rulecad/issues/1039) | When a topopt run's equations do not settle, the message tells the maker to change two options that optimise does not have or uses for something else. | topopt | S |
| [#1040](https://github.com/JoniBach/rulecad/issues/1040) | Two rare kinds of SVG drawing plot at the wrong size or with hidden shapes drawn, and no finding says so. | robots | S |
| [#1041](https://github.com/JoniBach/rulecad/issues/1041) | The last sentence of the machines guide's section on eight motors contradicts the one-board route the section has just shown. | documents | XS |
| [#1042](https://github.com/JoniBach/rulecad/issues/1042) | About a quarter to a third of a big 3D solve is still spent on one thread before the shared work starts, and the README's speed table for threads is out of date. | fea | M |
| [#1043](https://github.com/JoniBach/rulecad/issues/1043) | fea chooses the padding of odd-sided grids by an out-of-date estimate, which costs up to about a quarter of the solve's time on some grids, with answers unchanged. | fea | S |
| [#1044](https://github.com/JoniBach/rulecad/issues/1044) | A small stray bit drawn about one support gap above a part's top now passes, because the part under it is counted as a support to snip off. | printcheck | S |
| [#1045](https://github.com/JoniBach/rulecad/issues/1045) | Two measuring helpers that printcheck exports always assume a 0.42 mm print line, so they can disagree with the kit's own check on other printers. | printcheck | XS |
| [#1046](https://github.com/JoniBach/rulecad/issues/1046) | Two gear functions still test a gear's kind by name, though the kinds table says a new kind needs one entry only; no answer is wrong today. | gears | S |
| [#1047](https://github.com/JoniBach/rulecad/issues/1047) | Someone calling frames directly who gives their own measured rail through given.load gets the kit's figures instead, with no word said. | frames | S |
| [#1048](https://github.com/JoniBach/rulecad/issues/1048) | Large bores in gears and worms, and the plates under the example gearboxes' rings, are still drawn with a fixed number of sides and stray a little past the 0.01 mm tolerance. | gears | S |
| [#1049](https://github.com/JoniBach/rulecad/issues/1049) | Version 4 of the geometry library mends a memory leak the kit works round by hand, but twelve tests fail on it and two packages refuse it, so the kit stays on version 3.5. | repository | M |
| [#1050](https://github.com/JoniBach/rulecad/issues/1050) | A shared link not made by cad, or a damaged one, can carry a build step with no direction; the link checker takes it and the step's button then throws. | viewer | S |
| [#1051](https://github.com/JoniBach/rulecad/issues/1051) | The leg's parts type the shared gearbox's figures by hand, so a change to the gearbox's rule set would move the arm and leave the leg not fitting. | examples | S |
| [#1052](https://github.com/JoniBach/rulecad/issues/1052) | Removals and deprecations in release 15 were written under 'Changed', against the stability policy, and nothing checks a note's headings or title. | repository | S |
| [#1053](https://github.com/JoniBach/rulecad/issues/1053) | A rare test failure could not be traced because the log held only finding codes; the next one should say what happened. | cad | XS |
| [#1054](https://github.com/JoniBach/rulecad/issues/1054) | Flat mechanisms have one height for every part, so a push-push latch with a floor under its track cannot be described or checked. | flexures | L |
| [#1055](https://github.com/JoniBach/rulecad/issues/1055) | Shaping a spring takes many minutes, so the launcher's shapes are made by hand-run scripts and the design refuses to build after a change until they are run again. | flexures | M |
| [#1056](https://github.com/JoniBach/rulecad/issues/1056) | Moving a board part by 0.1 mm can turn a clean route into dozens of errors, and good placements are found by hand; measure it first, then let a command do the trying. | pcb | M |
| [#1057](https://github.com/JoniBach/rulecad/issues/1057) | The guitar example works round a tilt that measures under 0.001 degrees and that the print check already allows for, so the workaround can probably go. | examples | S |
| [#1058](https://github.com/JoniBach/rulecad/issues/1058) | The strap tensioner's pawl was placed by eye with its overlap check switched off, so nothing checks how deep it sits or how far it bends. | flexures | M |
| [#1059](https://github.com/JoniBach/rulecad/issues/1059) | cad and the model page each have an STL reader and they disagree: a text STL in capitals is shown on the page and refused by cad measure. | cad | S |
| [#1060](https://github.com/JoniBach/rulecad/issues/1060) | Nothing tells an author to write 'Part of #N', and a pull request that did part of an issue closed it by its wording when it merged. | repository | XS |
| [#1061](https://github.com/JoniBach/rulecad/issues/1061) | The three labels that change what CI does are missing from the repository's list of labels, and no test notices. | CI | XS |
| [#1062](https://github.com/JoniBach/rulecad/issues/1062) | cad's promise to stop a stalled git or gh has never been tried on Windows, because the tests of it are skipped there. | cad | S |
| [#1063](https://github.com/JoniBach/rulecad/issues/1063) | Old names kept 'for one release' are still there after two releases, with no list of them and no warning when one is used. | repository | S |
| [#1064](https://github.com/JoniBach/rulecad/issues/1064) | Most of cad's refusals share one general code, so a program has to read the English message to know what went wrong. | cad | L |
| [#1065](https://github.com/JoniBach/rulecad/issues/1065) | Only a check's JSON answer has a published schema, so the shape of the other commands' answers can change without notice. | cad | M |
| [#1066](https://github.com/JoniBach/rulecad/issues/1066) | Whether a design must run in the sandbox is decided by the host being named 'node'; it should be decided by something the host declares. | cad | S |
| [#1067](https://github.com/JoniBach/rulecad/issues/1067) | The thin-plate warning for an N20 motor mount says 'at least 2.4000000000000004 mm' where it should say 2.4 mm. | motors | XS |
| [#1068](https://github.com/JoniBach/rulecad/issues/1068) | The checks of bearing seats, snap pins and magnets are still inside cad, so a tool built on fixings alone can draw them but not check them. | fixings | M |
| [#1069](https://github.com/JoniBach/rulecad/issues/1069) | The arm and leg templates read the X1C's figures by name, so setting another printer changes nothing in their parts. | create-rulecad | S |
| [#1070](https://github.com/JoniBach/rulecad/issues/1070) | cad add accepts options that mean nothing for the kind being added, such as a torque on a pose, and drops them without a word. | cad | S |
| [#1071](https://github.com/JoniBach/rulecad/issues/1071) | The first check of a large optimised part, and each check after a change, takes about two and a half minutes, nearly all of it in slicing the part into layers. | printcheck | M |

Five of them come from `examples/LIMITS.md`, the list of what the kit's own examples could not do: [#1054](https://github.com/JoniBach/rulecad/issues/1054) to [#1058](https://github.com/JoniBach/rulecad/issues/1058).
Whether to make those five issues was one of the owner's open decisions. They were raised with the rest, as the owner
asked for every follow-up to be raised or closed. Any that is not wanted can be closed.

## Added to open issues

- **[#546](https://github.com/JoniBach/rulecad/issues/546) (frames):** some findings say "0.39 times under" where they mean over.
- **[#550](https://github.com/JoniBach/rulecad/issues/550) (units):** a drafted rule set writes a density cad then refuses, and the variables package, called by itself,
  does not notice `Gpa` typed for `GPa`.
- **[#651](https://github.com/JoniBach/rulecad/issues/651) (topopt):** the stop rule of the other kinds of run, and the robust run under a strain limit. macOS has now
  run the test, and it holds; the longest run there took 304 steps.
- **[#879](https://github.com/JoniBach/rulecad/issues/879) (launcher):** a comment in the code gives an old build time.
- [#545](https://github.com/JoniBach/rulecad/issues/545), [#546](https://github.com/JoniBach/rulecad/issues/546), [#549](https://github.com/JoniBach/rulecad/issues/549) and [#879](https://github.com/JoniBach/rulecad/issues/879) now say what is left on each.

## For the owner

[#1012](https://github.com/JoniBach/rulecad/issues/1012) gathers these follow-ups with what was still open from the low-priority page's decisions: actions, ten
questions with lettered answers, and prints and measurements. [#545](https://github.com/JoniBach/rulecad/issues/545), [#546](https://github.com/JoniBach/rulecad/issues/546) and [#549](https://github.com/JoniBach/rulecad/issues/549) hold questions of their
own. Four come first:

1. **Mark the old topopt versions on npm as deprecated.** Versions 0.2.2 to 0.3.9 carry code derived from a GPL program
   but are labelled MIT.
2. **Turn on Dependabot's security updates**, which are off, and check that its alerts are on.
3. **Check any board made from files older than #553** (28 November 2026): its diodes may be the wrong way round.
4. **Load the new streamer onto every Arduino that has the one from before #555**, before its next use.

## Not required

| Follow-up | From | Why no change is wanted |
|---|---|---|
| The dimension diff's command test is three to five times slower on Windows | [#986](https://github.com/JoniBach/rulecad/pull/986) | Starting programs costs more on Windows. The times table already allows for it, and nothing fails. |
| Two tests each build the whole docs site | [#983](https://github.com/JoniBach/rulecad/pull/983) | One shared build would save 18 seconds inside a part of 12 to 24 minutes, and could let a stale site be read. |
| The fea worker tests reach into the workers' messages (noted twice) | [#990](https://github.com/JoniBach/rulecad/pull/990) | There is no other way to test those paths without adding test-only faults to the shipped code. |
| One line of the frames guide is 135 characters long | [#989](https://github.com/JoniBach/rulecad/pull/989) | No rule limits a document's lines, and the page reads the same. |
| Four long functions are still over the complexity limit | [#984](https://github.com/JoniBach/rulecad/pull/984) | They are four of 145 that were listed on purpose when the limit was set for new code (#467). |
| The text of #511 names places that have moved |  | The change that closes #511 is being written now and works in the right files. |
| `cad check` gives a frame's size figures as tried, not as written | [#989](https://github.com/JoniBach/rulecad/pull/989) | By design. The finding says so, and names the command that gives the others. Working them out in each check would add 15 to 20 seconds. |
| The load on a castor's bolts is only a note | [#988](https://github.com/JoniBach/rulecad/pull/988) | The castor plate's own findings already hold each bolt to its share of the load. |
| On Windows, cad refuses a path that differs only in capitals |  | By design: it is the safe reading, chosen in the work on #500 and in pull request #768. Read in the code, not tried on Windows. |
| A program that ignores the stop signal can outlast cad's time limit | [#975](https://github.com/JoniBach/rulecad/pull/975) | cad starts no such program, and a harder stop would leave git's lock files behind. |
| Each part a schematic places for itself gets a chip-sized space | [#967](https://github.com/JoniBach/rulecad/pull/967) | It costs white space only. Tighter rows risk labels that overlap. |
| A via pad drawn as an L is sized by its whole reach | [#967](https://github.com/JoniBach/rulecad/pull/967) | It cannot matter with the one board maker the kit describes. To be raised if a maker with larger pads is added. |
| How far a slot breaks out of a notched pad is close, not exact | [#967](https://github.com/JoniBach/rulecad/pull/967) | The board fails either way, and only the "by how much" is rounded. |
| pcb's install figures had not been checked again | [#967](https://github.com/JoniBach/rulecad/pull/967) | They have been now, and they hold. One word (90 packages, now 91) can change with the next edit. |
| The mechanisms examples are one bare number from their limit | [#977](https://github.com/JoniBach/rulecad/pull/977) | That is the guard doing its job. Whether the limit is right is a question for the owner, in [#1012](https://github.com/JoniBach/rulecad/issues/1012). |
| A worm's thread moved up to 0.03 mm, where #881 allowed 0.01 mm | [#984](https://github.com/JoniBach/rulecad/pull/984) | The move is the repair: the old thread was 0.027 mm from the true one. The release notes say so. |
| The pose solver still misses 2 of 360,000 reachable targets | [#978](https://github.com/JoniBach/rulecad/pull/978) | #548's own finish line is met. It fails safe: it says "unreachable", never a wrong pose. |
| Two faces in one line, pushed the same way, are named as one push | [#968](https://github.com/JoniBach/rulecad/pull/968) | It is the rule the README states, and the load on the frame is right. |
| fea's threads turn on a memory switch for the whole process for a moment | [#980](https://github.com/JoniBach/rulecad/pull/980) | The switch only asks for memory to be freed. Dropping it would give back the 370 MB that #880 saved. |
| On Windows, a test run ended from outside leaves its folders behind | [#986](https://github.com/JoniBach/rulecad/pull/986) | It is Windows' own limit, and Ctrl+C does tidy up. Read in the code, not tried on Windows. The part that can be mended is in [#1018](https://github.com/JoniBach/rulecad/issues/1018). |
| The weekly coverage run has never run | [#930](https://github.com/JoniBach/rulecad/pull/930) | Its first run is due on Monday 28 December. It fails by itself if a package is under its floor. |
| Smaller notes of the medium leg, less the three raised as [#1011](https://github.com/JoniBach/rulecad/issues/1011), [#1070](https://github.com/JoniBach/rulecad/issues/1070) and [#1071](https://github.com/JoniBach/rulecad/issues/1071) |  | No user is known to meet them, or the cost is larger than the gain. The parts are listed below. |
| Questions on earlier pages that needed no ticket |  | They are limits the documents state, are on purpose, belong to outside packages, or harm nobody. |

The smaller notes of the medium leg, part by part:

- The frame check judges a flexure's gap only at the final bend.
- The fixings inventory guard misses three ways of writing a call. No code in the kit uses the first.
- The live view stops, and says so, if a step's surface cannot be drawn. No run is known to do it.
- Each cad command loads about 500 files, on purpose. Loading fewer would save about a tenth of a second.
- A failed import in a browser does not name its module. That is the browser's own message.
- A topopt example takes 36 seconds in Chrome.
- Motor analyses do not run under the memory limit. They are small.
- The leg's memory use on an 8 GB laptop is a check in [#1012](https://github.com/JoniBach/rulecad/issues/1012).
- More modules could have their types checked. The published types already are.
- The topopt 3D example leans when printed. The README says so.

If you disagree with a reason, say so on [#336](https://github.com/JoniBach/rulecad/issues/336) and the follow-up will be raised.

## Already fixed

- **#880 was closed without comparing the guitar hanger's size.** The nightly run on release 15's commit has since
  measured it, and it had not moved.

## How each was checked

1. An agent looked for the fault on main at release 15: it ran the command, or read the code. It gave an outcome, a priority and a size, and drafted the issue.
2. A second agent, which had taken no part in that work, was given the findings and told to prove them wrong with
   evidence of its own. It corrected the wording of many drafts, and changed the priority or outcome of four: `cad remove` ([#1000](https://github.com/JoniBach/rulecad/issues/1000)) and the close support ([#1009](https://github.com/JoniBach/rulecad/issues/1009)) went up to medium, the geometry library's memory
   leak ([#1049](https://github.com/JoniBach/rulecad/issues/1049)) went down to low, and the coverage run came off the owner's list.
3. Follow-ups that were one piece of work were joined into one issue.
4. Two more agents read the finished issues as a set, for doubles, priorities, line numbers and facts. They found none to
   drop and no priority to change. Every high and medium issue was read in full, and 23 of the 59 low ones; the rest had
   their form, numbers and line references checked.

What this does not cover:

- Some things could not be tried: they need Windows, a Mac, a printer, or a web address the machine used could not reach.
  The issues, and the rows above, say so.
- Whether four packages load from the two public CDNs has not been tried since release 15. It is a check in [#1012](https://github.com/JoniBach/rulecad/issues/1012).
  If one fails, that is a new issue, rated high.
- Four changes the owner decided on 26 December were being written while this page was. What they leave behind is not
  counted here.

## Next

1. Mend the two high faults, [#995](https://github.com/JoniBach/rulecad/issues/995) and [#996](https://github.com/JoniBach/rulecad/issues/996), and release them.
2. Take the medium issues where a check passes what it should not: [#999](https://github.com/JoniBach/rulecad/issues/999), [#1003](https://github.com/JoniBach/rulecad/issues/1003), [#1009](https://github.com/JoniBach/rulecad/issues/1009) and [#1011](https://github.com/JoniBach/rulecad/issues/1011).
3. Take the release and CI issues before the next large release: [#1006](https://github.com/JoniBach/rulecad/issues/1006), [#1007](https://github.com/JoniBach/rulecad/issues/1007), [#1008](https://github.com/JoniBach/rulecad/issues/1008) and [#1010](https://github.com/JoniBach/rulecad/issues/1010).
4. The rest of the medium issues, then the low ones, grouped by package.

## Sources

- The 76 new issues, each with its evidence and the pull requests it came from, and the owner's list, [#1012](https://github.com/JoniBach/rulecad/issues/1012).
- The [low-priority page](Hardening-low-priority-leg-2026-12-26), the
  [mediums page](Hardening-mediums-retrospective-2026-12-25) and the
  [progress report](Hardening-progress-report-2026-12-14), whose glossaries explain the terms used here.
- `examples/LIMITS.md`, and the agents' session notes, which are not on GitHub.
