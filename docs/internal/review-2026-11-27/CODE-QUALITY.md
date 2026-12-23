# rulecad: clean coding and maintainability, November 2026

> **About this copy (added 23 December 2026).** This note was written on 28 November 2026, the day after the
> [in-depth review](REPORT.md) and before the hardening work began, and is kept in the repository beside it. The same
> text is on the [wiki](https://github.com/JoniBach/rulecad/wiki/Code-quality-note-2026-11-28).
>
> - The text describes the kit as it was on 28 November 2026, at commit `e71ed25`. Much of it has changed since:
>   each finding that led to work is an issue under the tracking issue
>   [#336](https://github.com/JoniBach/rulecad/issues/336), and the
>   [hardening progress report to 14 December 2026](https://github.com/JoniBach/rulecad/wiki/Hardening-progress-report-2026-12-14) says where the work stood
>   then.
> - Paths on the reviewers' computer were turned into paths in the repository: `scratch/<unit>/` is a folder the
>   reviewers kept beside their checkout for their own scripts, and is not in the repository. A folder under `/tmp`
>   was their scratch space outside it. Neither is copied here: each finding's steps say what was run.
> - The evidence files it names (the `quality/` folder: the readers' notes, the figures and the scripts that made
>   them) are kept with the project's working records and are not copied.
> - The only other change to the text is this note and one phrase naming the readers, which was shortened.

This note answers one question the owner asked after the in-depth review of 27 November 2026 (`REPORT.md` in this
folder): how does the library hold up in terms of clean coding and maintainability? It stands beside that report and
uses its words. It covers `main` at commit `e71ed25`.

## The short version

- **The code is careful and correct, and hard to change safely.** It scores well on comments (3.8 of 5) and on how
  errors are refused (3.5), and poorly on how a line reads (2.0), on structure (2.2) and on ease of change (2.0).
- **It is more than twice as large as it looks.** Written as it is, the source is 48,061 code lines. Reformatted at
  120 columns it is 110,589. A quarter of all source characters sit on lines longer than 200 characters.
- **The debt is concentrated.** Every package holds two kinds of code: small leaf modules that are clean by any
  standard, and a few very long functions that tie them together. Eight functions run from 540 to 1,800 lines once
  formatted.
- **A formatter fixes about a third of it.** The readers put the split at 35 to 45% formatting and 55 to 65%
  structure.
- **A typical change touches 8 to 16 places, and a forgotten place is often caught by nothing.** This is the largest
  practical risk, and it explains several of the review's findings.
- **Nothing in the repository sets or enforces a style**, and no pull request has had a reviewer.
- **It is maintainable today by its author working with an AI agent.** It would be hard for a second contributor, for
  a reviewer reading a diff, and for any agent that cannot hold an 1,800-line function in view.

## How this was measured

- **By tools, over all 210 shipped source files** (tests, the vendored three.js, design templates and rule data left
  out): the TypeScript parser for sizes, line lengths, function length, cyclomatic complexity, nesting and names;
  ESLint 9 with its recommended rules and common limits; jscpd for copied blocks; Prettier to reformat a copy; git
  and GitHub for history. Complexity counts 1 plus each `if`, loop, `case`, `catch`, `?:`, `&&`, `||` and `??`; a
  function that holds inner functions carries their branches.
- **By six readers** (AI reviewers, Claude), one for each part of the code, all using one rubric of eight
  dimensions scored 1 to 5 (1 poor, 3 acceptable, 5 excellent). Each read eight or more files in full, chosen by
  rule so as not to pick only the worst: the three most changed and most complex, three of median size, and two that
  looked best. Each then read three functions cold and traced what a typical change would touch.
- **By three checkers**, who opened the readers' examples, tested their descriptions on 18 files the readers had not
  read, and argued the opposite case. All six readings were judged fair. One score was lowered. On the 18 other
  files the description held in 11, the code was better than described in 4 and worse in 3.

## The measurements

| Package | Files | Code lines | Formatted at 120 cols | Lines over 120 chars | Lines over 200 | Functions with complexity over 20 | over 50 | Worst | Functions over 60 lines once formatted | 1-2 letter names | Exports with JSDoc |
|---|---|---|---|---|---|---|---|---|---|---|---|
| cad | 72 | 15067 | 35345 | 28.4% | 9.6% | 139 | 44 | 572 | 136 | 58% | 204/392 |
| create-rulecad | 1 | 138 | 299 | 28.3% | 8.7% | 1 | 0 | 21 | 1 | 17% | 0/0 |
| docs | 17 | 740 | 1626 | 26.8% | 8.1% | 0 | 0 | 20 | 3 | 43% | 0/6 |
| fea | 4 | 2194 | 4361 | 19.1% | 4.3% | 22 | 5 | 255 | 20 | 71% | 22/25 |
| fit | 1 | 216 | 352 | 9.7% | 0.9% | 2 | 0 | 25 | 2 | 74% | 5/5 |
| fixings | 12 | 2644 | 6691 | 34.8% | 11.5% | 19 | 8 | 122 | 24 | 48% | 113/127 |
| flexures | 31 | 7888 | 17562 | 24.5% | 6.4% | 46 | 13 | 572 | 81 | 62% | 170/245 |
| frames | 25 | 6758 | 18895 | 36.8% | 12.7% | 58 | 15 | 217 | 78 | 54% | 214/214 |
| gears | 7 | 1098 | 2276 | 23.5% | 5.7% | 9 | 0 | 48 | 8 | 55% | 35/35 |
| keyboard-layout | 1 | 64 | 100 | 12.5% | 1.6% | 1 | 0 | 27 | 0 | 28% | 5/5 |
| model-link | 1 | 582 | 1138 | 22% | 5.5% | 7 | 3 | 69 | 4 | 63% | 24/33 |
| motors | 3 | 397 | 902 | 27.2% | 9.3% | 3 | 0 | 35 | 4 | 45% | 16/16 |
| pcb | 3 | 2742 | 6074 | 26.5% | 4.7% | 28 | 6 | 204 | 25 | 60% | 35/72 |
| printcheck | 1 | 512 | 1088 | 20.9% | 6.3% | 4 | 2 | 158 | 4 | 64% | 5/8 |
| robots | 6 | 1560 | 3071 | 17.5% | 3.2% | 16 | 2 | 67 | 15 | 64% | 28/31 |
| scripts | 8 | 908 | 1747 | 22.6% | 5.3% | 6 | 0 | 31 | 6 | 48% | 37/48 |
| shapes | 6 | 557 | 1048 | 20.3% | 2.3% | 0 | 0 | 19 | 2 | 49% | 33/34 |
| smooth | 3 | 485 | 957 | 19.8% | 2.1% | 3 | 1 | 194 | 2 | 65% | 4/10 |
| topopt | 1 | 2006 | 3576 | 14.6% | 1.6% | 20 | 5 | 114 | 20 | 64% | 27/29 |
| variables | 1 | 349 | 717 | 21.5% | 5.2% | 5 | 2 | 82 | 4 | 44% | 5/10 |
| versions | 1 | 93 | 143 | 21.5% | 2.2% | 1 | 1 | 90 | 1 | 57% | 6/6 |
| viewer | 5 | 1063 | 2621 | 20.4% | 4.5% | 10 | 4 | 117 | 11 | 54% | 0/0 |
| **All source** | 210 | 48061 | 110589 | 26.9% | 7.9% | 400 | 111 | 572 | 451 | 58% | 988/1351 |
| Tests | 41 | 21258 | | 31.6% | 6.3% | 6 | 0 | 42 | | 59% | |

Other figures:

- Median code line 77 characters; one line in ten is over 183; the longest is 3,954 characters
  (`packages/cad/lib/framecheck.mjs`).
- Once reformatted, functions over 60 lines go from 120 to 451, and over 150 lines from 28 to 147. The longest:
  `lamina()` 1,807 lines, `fastenOf` 1,461, `expandGuides` 940, `frameModelOf` 838, `simulate` 643, `sizing` 601,
  the board `checks` 547, the viewer's `show` 542.
- 400 functions have a complexity over 20, and 111 over 50. A common limit for new code is 10 to 20.
- 2,565 lines carry more than two statements. There are 499 nested conditional expressions.
- 58% of declared names are one or two letters long.
- Copied blocks are rare: 1.3% of tokens. The repetition the review counted (24 cross products, 22 dot products,
  about 13 point-in-polygon routines, 8 linear solvers) is small helpers written again in each file.
- 73% of exported declarations carry JSDoc (`cad` 52%, `pcb` 49%, the viewer none). Comments are 10% of source
  characters and 1.5% of test code.
- ESLint also found 136 unused variables, 54 empty blocks (mostly `catch {}`), 237 shadowed names, and one duplicate
  key in an object (`packages/frames/fitting.mjs:528`: the first `depth` is dead).
- History: 44 days, 195 commits on `main`, one author. The last 60 merged pull requests added a median of 620 lines
  (the largest 13,292) over a median of 16 files, were open a median of 10 hours, and none had a review.
- The files changed most are also among the most complex: `cad/bin/cad.mjs` (53 commits), `cad/lib/assembly.mjs`
  (24), `cad/lib/optimise.mjs` (26), `viewer/site/view.mjs` (22), `topopt/topopt.mjs` (19), `pcb/pcb.mjs` (19).
  `packages/cad/test.mjs` has been changed in 74 commits.

## The readers' scores

| Part of the code | Reading a line | Structure | Naming | Comments | Errors | State and coupling | Testability | Ease of change |
|---|---|---|---|---|---|---|---|---|
| cad: the command and its core library | 2 | 2 | 3 | 4 | 4 | 2 | 2 | 2 |
| cad: assemblies, fastening, motors, optimise, and the frame modules | 2 | 2 | 3 | 4 | 3 | 2 | 3 | 2 |
| The numerical packages: fea, topopt, flexures | 2 | 2 | 3 | 4 | 3 | 2 | 3 | 2 |
| The hardware packages: fixings, frames, gears, motors, robots | 2 | 3 | 3 | 4 | 4 | 3 | 3 | 2 |
| The foundation and web-facing packages | 2 | 2 | 3 | 4 | 4 | 3 | 3 | 2 |
| The tests as code, and what a second contributor meets | 2 | 2 | 3 | 3 | 3 | 3 | 3 | 2 |
| **Mean** | **2.0** | **2.2** | **3.0** | **3.8** | **3.5** | **2.5** | **2.8** | **2.0** |

## What is good

- **Comments say why.** Module headers orient a reader, constants carry the measured reason behind them, and tables
  such as `FASTEN` and the `DEFAULTS` of fixings and frames name every working figure with its rule, kind, source
  and date. This is better than most code of any age.
- **Errors are refused at the door, in plain words, before anything is written.** `CadError` carries a code, a file
  and a path; robots refuses by code and sentence.
- **The leaf modules are clean.** `cad/lib/errors.mjs`, `jsonedit.mjs`, `workspace.mjs` and `targets.mjs`;
  `fea/fea.mjs` and `flexures/beams.mjs`; `gears/contact.mjs`, `fixings/draw.mjs` and `robots/kinematics.mjs`;
  `keyboard-layout`, `versions`, `shapes` and `fit`. Most of their functions are pure and short.
- **Some machinery is already right:** types generated from JSDoc, a cache salt that hashes whole package folders,
  frames driven by data so that a new maker's profiles are mostly JSON, a test that keeps the small packages free of
  dependencies and import loops.
- **The tests are an excellent specification.** Names are sentences about behaviour, refusals are pinned by name,
  and numerical tests cite their source. The small packages' tests run in seconds.

Examples the readers picked out:
**cad: the command and its core library**

- `packages/cad/lib/errors.mjs:4-22`: CadError and located() give every refusal a code, a file and a JSON path; tiny, with JSDoc, and reused everywhere.
- `packages/cad/lib/edit.mjs:121-125, 305-318`: The contract is stated once and enforced by one exit, finish(): parse, schema, check the names, write only if not a dry run, and return { file, written, changes, findings }.
- `packages/cad/lib/jsonedit.mjs:1-74`: Edits that keep the layout, done with a small scanner; the header explains the approach, and getAt, setAt and appendAt are short and documented.
- `packages/cad/lib/workspace.mjs:53-73`: The trust model is explained in prose (why it is asked, where it is kept), and each function is one line of intent.

**cad: assemblies, fastening, motors, optimise, and the frame modules**

- `packages/cad/lib/fasten.mjs:43`: FASTEN gives each working figure a value, unit, rule, kind, source and date, so every number a check rests on can be traced and replaced by a measurement.
- `packages/cad/lib/fasten.mjs:158`: profile() is a pure geometric unit with exact JSDoc on its inputs and its return shape, a why-comment for each tolerance, and a direct test (test.mjs:517).
- `packages/cad/lib/slotnuts.mjs:26`: The computing (nutGroupsOf, closuresOf, waysOf, preloadOf, trappedOf), each with JSDoc, is kept apart from the reporting (slotNutChecks at :122), so withPreload and cad order reuse the same data.
- `packages/cad/lib/framegen.mjs:86`: expandFrame is pure: it returns a new assembly plus the model, refuses clashes by name, and the module header explains why the expansion is what the rest of cad sees.

**The numerical packages: fea, topopt, flexures**

- `packages/fea/fea.mjs:280`: solve() checks every input by name before any work and says what is wrong in the caller's terms ('cell 12's stiffness is 0...', 'nothing is held'), then dispatches to three small solvers.
- `packages/fea/fea.mjs:102`: The backend seam (operator/multiply/diagonal/smooth, dot, axpy) is documented, has a conformance suite, and is what lets threads.mjs swap in workers without touching the solvers.
- `packages/flexures/kirigami.mjs:33`: The NECK table records its provenance, its grid and its date, ships the function that regenerates it (neckFE), and the test re-runs one row. Data you can check.
- `packages/topopt/topopt.mjs:268`: Each filter is a small object {apply, adjoint} with a cited header. A unit can be tested alone by finite differences and combined by composition (processFilter, model).

**The hardware packages: fixings, frames, gears, motors, robots**

- `packages/fixings/model.mjs:41-67`: DEFAULTS: every working figure has its value, unit, rule in words, kind (spec/estimate/community), source URL and checked date, so provenance travels with the number into each result's rests.
- `packages/fixings/model.mjs:182-195`: HEAD_FIGURES/NUT_FIGURES tables with madeOf(): which heads and nuts a size comes in is derived from the data, not coded per head, so headOf and nutOf are generic.
- `packages/fixings/draw.mjs:31-44`: lathe(): a pure geometry helper with a JSDoc that states the profile convention and the triangle count; the module header says plainly that nothing here knows a thread.
- `packages/fixings/seats.mjs:54-88`: The twin pattern: counterboreModel computes numbers, rests and findings; counterbore() only turns them into a solid. Each model is testable without geometry.

**The foundation and web-facing packages**

- `packages/pcb/pcb.mjs:56`: mount() is a model refusal: options checked at the door, unknown keys named with the known list, each bad value shown with what was got and a working example, the rule-set name in the message.
- `packages/keyboard-layout/keyboard-layout.mjs:1`: A header that documents the format with a JSON example, then small pure functions (key, rowOf, isGap, keys, width, project) whose JSDoc typedefs match; no imports, no I/O.
- `packages/versions/versions.mjs:47`: compare() has complexity 90 yet reads easily: a flat list of rules, one line each as add(kind, reason). You add a rule by adding a line, and the semver policy for physical parts is stated in the header.
- `packages/pcb/circuit.mjs:1`: A 45-line spec of the board description before any code, and circuitJson() (104-299) laid out as named stages (parts, planes, traces, silk, autorouter, pours, schematic) that read top-down.

**The tests as code, and what a second contributor meets**

- `packages/fea/frame-cases.mjs:1-24`: The header says what the file covers and how to get a report (FRAME_REPORT=1). close() asserts and records each figure against a cited closed-form answer (Roark, Timoshenko), so a failure prints the case, the got and want values, and the error.
- `packages/cad/test.mjs:13-22`: workspace() makes a real, isolated temporary workspace the way the README does: its own package.json, linked node_modules and a trust list kept out of the user's home. It returns done() for a finally block. This is the right seam, and the right one to export.
- `packages/fea/test.mjs:82-95`: A regression test that says in plain words which bug it guards: the 2D smoother skipped a node with one dof fixed. It checks against the direct solver and bounds the iteration count.
- `packages/fit/test.mjs:49-55`: Refusals pinned by name in four short lines, each matching the key fragment of the message rather than the whole sentence, so it survives rewording.

## What is not

**1. Density.** A typical function cannot be read at reading speed. Sums, the words of a finding and the source of a
figure share one line of 300 to 700 characters. Read cold, a typical function was rated moderate in five parts and easy in one; the worst
function very hard in five and hard in one; the best easy in all six.

**2. A few very long functions hold most of the logic and most of the state.** `fastenOf` is a closure of 330 lines
per screw; `lamina()` is one closure of 724 lines whose "extracted" stages are handed 12 to 24 of its variables and
cannot run alone; `optimise` runs five strategies over about fifteen shared variables; `cad.mjs`'s `main` is a
190-line chain of `if` that also holds the bodies of seven commands.

**3. State that travels unseen.** `opt()` reads the command line globally from 67 functions. The workspace and its
configuration are fixed when a module loads. Checks on an assembly pass results to each other by writing on the
assembly, in an order nothing enforces.

**4. Lists kept by hand, in several places.** This is what makes change risky:

| Change traced | Places to edit | If one is forgotten |
|---|---|---|
| Add cad stats <project>/<object>: a part's triangle count and volume, with --json | 8 | COMMANDS: a runtime refusal ('no command'). Dispatch: falls through to HELP with exit 1 (cad.mjs:667). HELP, README, AGENTS.md: nothing, as no test checks that HELP lists every COMMAND. |
| Add --quiet to cad check (show only warnings and failures) | 10 | OPTIONS: a runtime refusal ('no option --quiet'). FLAGS: a runtime error only when --quiet is last or comes before the ref. A missed board or assembly path: nothing. Because options are global, cad export --quiet would be accepted silently. |
| Add a screw joint type: turning coupled to travel by a lead | 16 | The schema (a lead key is refused) and jointMatrix's default throw are caught at runtime. A missed motionData field (viewer turns without travel), mountStation, or the loads/motors type gates (the joint is treated as a plain revolute) are caught by nothing unless a new test asserts them. |
| Add a fasten check with its own code: thread engaged in a nut shorter than the nut | 7 | Leaving the code out of CODES drops the findings silently, and only a new test asserting the code catches it. The README and header are caught by nothing. The card text and JSON output follow automatically. |
| Add a tapered-leaf generator to the flexures catalogue, usable as a lamina joint from a cad design and documented | 10 | A runtime error for models and ports (lamina refuses 'no flexure', ports throws). Nothing for LEAFLIKE, OWN_BLOCKS/OWN_ROUNDS or centrelines: the joint then turns about the wrong pivot, gets extra rounds, or loses its physics with only an info line. The README is checked only if a figures test is written. |
| Add a material property (a fatigue strength) read from a rule set by fea and flexures | 10 | The rules test (checkRuleSet against vocabulary.json) catches a name missing from the vocabulary and a set without source or kind. Nothing catches a flexure or frame check that keeps reading strainLimit or strength, or a design that never passes the new key. |
| Add a flanged button head to fixings | 14 | fixings/test.mjs:89 catches GRAMMAR missing a HEADS word; the rules vocabulary test refuses undeclared figure names; fixings/test.mjs:53 deepEquals m3's made.heads. Nothing catches hardware.mjs (draws a cap), ACCESS_KEYS (access op refuses with a misleading message), the schema text or the docs. |
| Add a profile family from a new maker to frames | 6 | frames/test.mjs:29-35 fails if a published set is missing from catalogue.mjs; profileModel refuses unknown slot families and families by name. Rule-set typos are caught by the rules vocabulary test. |
| Add a gear type (helical exists; traced as a new kind such as a cycloidal or face gear) | 10 | The explicit kind lists in mesh, printable and strength throw for an unknown kind. contact, diagram and assembly fall through to 'external' and produce wrong numbers with no error; only a new test would catch them. |
| Add a minimum wall thickness check to printcheck, shown by cad check and in the viewer with a code, a plain sentence and a test | 11 | Nothing, apart from the new test itself. cad check shows it with no change (cad.mjs:1033 passes every finding). A missed validation, rule-set entry, viewer default or README line raises no error. A new warn on the example designs would turn up only in cad's own tests. |
| Add a licence field to a model link: encode, decode, limits, viewer and tests | 9 | Nothing. decode accepts unknown top-level fields, so a missed validator goes unnoticed, and the viewer's textContent keeps it safe. The typedef is not type-checked (scripts/types.mjs only emits .d.mts). If the assembly builder is missed, assembly links simply lack the field. |

**5. Helpers written again per file, and drifting.** `mm` rounds to three decimal places in fixings and two in
frames. The thresholds that tell plastic from aluminium from steel are copied in four places. The block that checks
an object's file is copied for boards in `cad.mjs` and has already drifted: the board's finding has no code.

**6. The test suite's largest file.** `packages/cad/test.mjs` is 7,386 lines (18,097 once formatted) with 168
scenario tests and no grouping. A `write()` helper is written again 54 times and a command runner 36 times. Every
call starts a process, so the three tests found for `cad set` take 52 seconds, and there is no way to run the tests
of one command. Tests assert whole sentences, so a change of wording in one pull request can break another's.

**7. No stated style and no tools.** There is no formatter, linter or editor configuration, and `CONTRIBUTING.md`
does not say what line length, naming or error style is expected. A diff of a 1,274-character line cannot be
reviewed.

### How this connects to the review's findings

The review's main finding was checks that pass what they should fail, and it placed them "where one check meets the
next". Those meeting points are inside the long functions with shared state described above. Two faults are upkeep
faults directly: a copied check that has drifted (the board's finding has lost its code), and two "find the bays"
routines that disagree, so the build page never squares one kind of box. A third is waiting: a new screw check
whose code is left out of a hand-kept list has its findings dropped without a word. Poor changeability is already
costing correctness.

### The fair counter-view

The checkers were asked to argue that the readers were too harsh. Their case: the density is consistent and
deliberate; one author works with an agent that reads whole files and searches well; one statement per line suits
that; the tests pin what users see; and the commonest change, adding catalogue data, is cheap and checked. That
case holds while the project is one person and an agent. It stops holding at the three things planned next: other
contributors, a front end built on these modules, and continued growth at the present rate.

## What to do, cheapest first

| Step | What | Size | Risk and guard |
|---|---|---|---|
| 1 | Run Prettier once over source and tests (120 to 140 columns), with a small ESLint set (unused variables, empty `catch`, duplicate keys), both checked in CI. | A day | No behaviour changes; the tests are the guard. Do it when no pull requests are open, and list the commit in `.git-blame-ignore-revs`. |
| 2 | Write the style down in `CONTRIBUTING.md`: line length, what `d`, `b` and `s` mean, the one shape of a finding, the one way to refuse, how to run a single test, a size to aim for in a pull request. | Half a day | None. |
| 3 | A complexity limit for new and changed functions only (say 30), so the debt stops growing while the old code is left alone. | An hour | None. |
| 4 | Replace hand-kept lists with one table each: commands in `cad`, joint types, flexure kinds, screw heads, finding codes, link fields. A missing entry then fails loudly or cannot happen. | A few days each | The existing tests; add one test per table that every entry is complete. |
| 5 | One small shared helper module per layer (vectors, rounding, material class, naming). | A few days | Outputs may move in the last decimal place where helpers disagree today; the dimension comparison should show none. |
| 6 | Split `packages/cad/test.mjs` by command around one exported helper module; assert codes and key fragments in place of whole sentences. | A week | None to the product. |
| 7 | Cut the longest functions into stages over a named state object, one at a time, when each is next changed: `fastenOf`, `lamina`, `expandGuides`, `frameModelOf`, `simulate`, `sizing`, `optimise`, the board `checks`, the viewer's `show`. | A week or more each | The highest risk; do it behind the seeded-defect tests the review recommends. |
| 8 | Give every finding a code and keep a registry; type-check the JSDoc in CI. | A few days | None. |

Steps 1 to 3 cost two days and change nothing a user sees. Step 4 removes the silent failures. Steps 6 and 7 are the
same work as stage 6 of the review's plan ("structure, before the front end").

What the readers proposed for each part:
**cad: the command and its core library**

- Make one command table drive help, validation and dispatch (packages/cad/bin/cad.mjs:42-200, 478-669; effort L). This replaces six hand-kept lists and the if chain. Options can then be scoped per command, help and did-you-mean are generated, and --quiet becomes a one-row change.
- Pass parsed options in; move command bodies to lib/commands returning data (packages/cad/bin/cad.mjs (opt() in 67 functions); check 597-621, analyses 365-434, releases 1037-1121, links 946-991; effort L). This ends the global argv dependence and separates computing from printing: one text/JSON renderer, unit tests without spawning, and reuse by a front end.
- One fileFindings/checkObject for object, board and release (packages/cad/bin/cad.mjs:597-617, 813-831, 1037-1043; effort S). Three copies have already drifted (codes, no-rule warnings); one function returns the findings list.
- Make the workspace an object and stop import-time work (packages/cad/lib/workspace.mjs:24-45; packages/cad/lib/design.mjs:128-150; effort M). This lets one process serve two workspaces, makes tests independent of cwd, and stops cad help/--version from paying for hashing every helper package.
- Let makers own their generated names (packages/cad/lib/edit.mjs:165-187 and the modules it mirrors (assembly, guides, panels, fittings); effort M). Edit validation would follow a renamed part instead of silently disagreeing with the build.
- Split test.mjs by command and add a guard and lint layer (packages/cad/test.mjs; repository root (no eslint/prettier config); effort S). Smaller files run in parallel and fail locally. A guard test catches HELP/README drift, and ESLint with no-shadow, complexity and max-len in CI stops new collisions like pick, report and rel.

**cad: assemblies, fastening, motors, optimise, and the frame modules**

- Cut fastenOf's per-screw closure into stage functions (packages/cad/lib/fasten.mjs:591-920; effort L). The core of the kit's most trusted check is one 330-line closure. Stages that take and return plain data (seat, passed holes, far end, length, engagement, seat pressure, hardware) can be read, tested and extended one at a time, and CODES can come from the stage list.
- Make checks pure: return derived data instead of mutating the assembly (packages/cad/lib/assembly.mjs:1013 (beltLoads), :690/:735/:544 (gear meshes and planetaries writing joints), framecheck.mjs:205 (snap); effort M). Hidden order between checks is the main way a future change breaks something far away. Explicit inputs let checkAssembly run checks in any order, or alone in a test.
- A joint-type and item-kind registry (packages/model-link/model-link.mjs:296 plus the j.type gates in loads, motors, machine, task and framecheck; assembly.mjs:143-258; effort M). One table per concept (dofs, matrix, isSlide, travel per unit; item builder and carried fields) turns 16-place changes into 3-place ones and makes motionData copy every declared field.
- One small shared module for vectors and names (assembly.mjs:499/603/640/679, fasten.mjs:33-37, motors.mjs:112-115, wires.mjs:107-108, plus 7 copies of isNamed and 10 of top; effort S). Copies already drift (wires' top splits on '.' only; mm rounds to 2 or 3 places under one name). One import removes a class of silent differences.
- Separate the sentence from the logic, then format (fasten.mjs:777-818 and :832, assembly.mjs:258 and :899-902, the planetary maths at :536-591; effort S). Most 400+ character lines are a template string with ternaries inside. Computing the values and choosing the phrase first, then formatting at 120 columns with Prettier in CI, would remove most of the line-readability cost.
- Stop keying caches on function source text (packages/cad/lib/optimise.mjs:340 and :354; effort S). Comment edits silently invalidate minutes-long optimisations, and the next editor cannot see it. An explicit version plus a hash of a solver-facing module is visible and deliberate.

**The numerical packages: fea, topopt, flexures**

- Turn lamina() into a Mechanism object and stage functions over it (packages/flexures/lamina.mjs:89-812, print3d.mjs, checks.mjs; effort L). This is the group's worst function and the third-hottest file; every change to a check now needs the whole 724-line closure in your head, and the stages cannot be tested alone.
- One flexure-kind registry (packages/flexures/compose.mjs:21-63, plane.mjs:17-18, lamina.mjs:163, physics.mjs:29, flooded.mjs:53; effort M). It removes five to seven hand-kept lists and the duplicate OWN_BLOCKS/OWN_ROUNDS, and a test can then assert that every kind fills every slot. That turns silent misses into failures.
- Split topopt optimise and model by strategy, and stop sharing scratch buffers (packages/topopt/topopt.mjs:834-1328; effort M). Five strategies share about fifteen mutable locals in one loop, and results depend on calling physical() again to restore buffers; each strategy as its own step function would make a sixth safe to add.
- Split frame sizing into validate, evaluate, search and report (packages/fea/frame.mjs:813-1087; effort M). The 275-line function has six jobs and an unstated pruning invariant. Named functions with the invariant in JSDoc make the stress pass (prior F6) and new limits safe to change.
- One refusal helper and one findings shape across flexures and fea (kirigami.mjs:28 refuse, core.mjs:30 need, gripper.mjs plain Error; findings in lamina.mjs:107 vs gripper.mjs:187; effort S). Callers and agents today must know three error forms and two finding shapes. One refuse(code, text) and one finding(level, code, text, values) make the messages, already excellent, uniform and machine-readable.
- Housekeeping pass: dead code, orphaned JSDoc, shared small helpers, a formatter (topopt.mjs:1858 lift, topopt.mjs:85/821, beams.mjs:155, fea.mjs:633 (vonMises restated), duplicate heaps and cross products; effort S). Cheap fixes that stop editors showing wrong docs and remove places a fix has to be made twice. Prettier at 120 columns plus an ESLint complexity budget on new code stops the line-length debt growing.

**The hardware packages: fixings, frames, gears, motors, robots**

- One shared helpers module for the hardware packages (fixings/model.mjs:70-88 as the source; copies in motors/motors.mjs:48-58, frames/*.mjs (19-21 files), magnets.mjs:18, strength.mjs:27; effort M). Ends about 90 re-declarations, the mm() 2 vs 3 dp drift, the two printerOf shapes and the copied OUT/LIP constant; a fix to shown() or finding() is then made once.
- Run Prettier (about 140 columns) once, and add a lint config (whole group, fixings and frames above all; effort S). Removes the 300-700 character lines that mix arithmetic and prose, makes diffs reviewable, and turns nested ternaries into visible structure; roughly half the reading difficulty measured here.
- Split finding prose from the sums (fixings/strength.mjs (stripping, preload, seating, screwLoad), motors/motors.mjs:240-258, frames/guide.mjs:103-105; effort M). Each check would become numbers, then a verdict, then text by a small named helper; reviewers could check a formula without parsing the message, and tests could assert values rather than prose.
- Per-kind dispatch tables in place of if/ternary chains (frames/ops.mjs:92-254 (OPS entries), gears contact.mjs:36-48 and diagram.mjs:33-48 (gear kind descriptor), fixings/hardware.mjs:70-76 (head outlines), motors performance() :358-382; effort M). A new op, gear kind, head or motor type becomes one table entry, and a missing entry is refused instead of falling through to a default branch.
- One material classifier and one head-key source (fixings/strength.mjs:45 and model.mjs:392; frames/ops.mjs:55,257; frames/join.mjs:92; cad/lib/fasten.mjs:578; effort S). Four copies of the 20/100 GPa thresholds plus a name-regex variant can disagree on the same material; ACCESS_KEYS duplicates HEAD_FIGURES.
- Coded refusals across fixings and frames, as in robots (fixings/*.mjs, frames/*.mjs throw sites; robots/kinematics.mjs:21 refuse() as the model; effort L). Callers could branch on error.code instead of rewriting messages by regex (motors.mjs:197, guide.mjs:191), and tests could assert codes, not wording.

**The foundation and web-facing packages**

- Give every finding a code, and keep a registry of codes (packages/pcb/pcb.mjs:956-1405, packages/printcheck/printcheck.mjs, packages/viewer/site/view.mjs:1011; effort M). pcb findings are { level, text } only, so tests match prose (pcb/test.mjs:53-56) and cad cannot key on them. A registry (code, short sentence, docs anchor) would let the viewer, cad check --json and the docs share one list, and makes a missed place in exercise (a) visible.
- Break pcb checks() and printcheck check() into ordered lists of check functions (packages/pcb/pcb.mjs:1207, packages/printcheck/printcheck.mjs:56; effort M). These two hot-spot functions (cx 204 and 158) are where false passes were found yesterday. One function per check, taking a shared read-only context and returning findings, ends the side effects inside filters and lets each check be tested alone.
- Declarative link schema with an allow-list (packages/model-link/model-link.mjs:124-211; effort M). The header, typedef and problems() would come from one table. Messages would name a path ('motion.joints[3].dofs'), and unknown fields would be refused, so a new field (exercise b) is caught when one place is missed.
- Split model-link.mjs and view.mjs by the seams they already mark (packages/model-link/model-link.mjs (codec, motion, stl, mesh, bambu3mf), packages/viewer/site/view.mjs (banner sections); effort M). Each part changes for its own reasons. The banners already mark the cuts, and shared helpers (el, toView, saveBlob) would be written once instead of four times.
- Type-check the JSDoc in CI (scripts/types.mjs, CI workflow; effort S). JSDoc is misplaced in at least four places, and typedefs such as Model and Printer drift unseen. A checkJs pass over the TYPED packages plus pcb makes the documented shapes enforceable, at no runtime cost.
- Run a formatter on the line-level density only, with a wider width for messages (repository-wide; worst here are pcb.mjs, view.mjs, printcheck.mjs and model-link.mjs; effort S). Prettier turns the boolean validator chains and big object literals into readable lists (model-link:145 becomes a 14-line list). Long message templates stay long, so pair it with small plural and list helpers.

**The tests as code, and what a second contributor meets**

- Split cad/test.mjs by command around an exported helper module (packages/cad/test.mjs into packages/cad/test/{new,set,check,fasten,frame,machine,optimise,examples,...}.test.mjs plus packages/cad/test/helpers.mjs; effort L). It is the one file touched in 74 commits. Tests for a command become findable and shardable, new tests get the helpers CONTRIBUTING assumes, and the 54 in-place write() and 36 spawnSync runners collapse into a few documented helpers.
- One CLI runner that keeps the exit status, plus checkJson() (packages/cad/test.mjs:20 and the 36 spawnSync(BIN) copies; effort M). About 640 calls currently pass whatever the exit code. One runner returning { status, out, json } with cad.ok() and cad.refused(code) makes intent explicit and short.
- Add Prettier (120 columns) and a small ESLint config, run in CI (repository root, .github/workflows/test.yml, plus .git-blame-ignore-revs; effort S). Settles line length and one statement per line by tool, not by reading. On tests the reformat is safe (cad/test.mjs 7,386 to 18,097 lines, fea 165 to 304) and makes every later diff readable.
- Assert codes and key fragments, not whole sentences (packages/cad/test.mjs (for example L232) and the frames/fixings tests that match long messages; effort M). Rewording a message, or adding a rule set, breaks tests far away. That is how main broke in e71ed25. Codes already exist on every finding and most refusals.
- Fixture designs as files, and shared numeric assert helpers (packages/cad/test.mjs (49 one-line design strings); near/within/close/coded copies in flexures, frames, fea, fixings and topopt tests; test/ for the shared helpers; effort S). Fixtures become readable and lintable as real JSCAD files. One relClose()/byCode() in test/assert.mjs replaces 28 inline tolerance asserts and six differently named filters.
- A contributor section: running one test, style, PR size (CONTRIBUTING.md and .github/pull_request_template.md; effort S). A second contributor cannot find out from the repository how to run a single test, what style to keep or how big a PR should be. A dozen lines would answer all three. Branch protection, so tests must pass before a merge, belongs with it.

## Limits

- The readers sampled; they did not read every file. The checkers' test on 18 other files suggests the sample was
  fair.
- Scores are judgements by AI reviewers against a conventional standard of clean code. The measurements do not
  depend on them.
- The complexity figure is stricter than some tools': it counts `&&`, `||` and `??`, and adds inner functions to
  the function that holds them.
- Nothing was changed in the repository.

## Where the evidence is

In the `quality/` folder beside this note: each reader's notes (`<part>.md`), the checkers' notes (`check-N.md`),
`quality-result.json` (the readers' and checkers' results as data), `metrics.json` and `metrics-fmt.json` (per-file
figures as written and reformatted), `hotspots.json`, and the scripts that made them (`metrics.mjs`,
`eslint.config.mjs`).
