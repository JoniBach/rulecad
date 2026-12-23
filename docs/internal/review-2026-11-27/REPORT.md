# rulecad in-depth review, November 2026

> **About this copy (added 23 December 2026).** This is the review as written on 27 November 2026, before the
> hardening work began, kept in the repository so that issues can link to its evidence. The same text is on the
> [wiki](https://github.com/JoniBach/rulecad/wiki/In-depth-review-2026-11-27).
>
> - The review first opened with a request to keep it private until the three critical findings in section 1 were
>   fixed. They were fixed and published in `@rulecad/cad` 0.8.0 on 29 November 2026
>   ([release pull request #574](https://github.com/JoniBach/rulecad/pull/574)), and every issue labelled security
>   that came from this review was closed and its fix released by 21 December 2026, so the security findings
>   (`findings/security.md` and their lines here and in `findings-all.md`) are included.
> - The text describes the kit as it was on 27 November 2026, at commit `e71ed25`. Much of it has changed since:
>   each finding that led to work is an issue under the tracking issue
>   [#336](https://github.com/JoniBach/rulecad/issues/336), and the
>   [hardening progress report to 14 December 2026](https://github.com/JoniBach/rulecad/wiki/Hardening-progress-report-2026-12-14) says where the work stood
>   then.
> - Paths on the reviewers' computer were turned into paths in the repository: `scratch/<unit>/` is a folder the
>   reviewers kept beside their checkout for their own scripts, and is not in the repository. A folder under `/tmp`
>   was their scratch space outside it. Neither is copied here: each finding's steps say what was run.
> - The earlier review it names, `docs/review-2026-11.md`, is now [`docs/internal/review-2026-11.md`](../review-2026-11.md).
>   The findings' data files (`findings/_all-results.json` and one `.json` file per unit) hold the same findings as
>   `findings-all.md` and are not copied.
> - The only other changes to the text are this note, which replaces the request to keep the report private, three
>   phrases naming the reviewers, which were shortened, and one quotation of a README's link in
>   `findings/docs-readiness.md`, put in code marks so that it is not read as a link.

This is an independent review of the whole rulecad kit: the `cad` command, all 21 packages, the examples, the
documents, the tests and the release process. It was commissioned by the owner at a milestone, before choosing between
two next steps: advertising the kit to users, or building large new features such as more libraries or a front end
(a local web design environment). It says how the kit performs, where the problems are, and how to put each right.

## The short version

- **The engineering core is strong.** Where a number was checked against a textbook, a standard or a maker's sheet, it
  was right almost every time: gears, threads, sections, the beam and frame solvers, the optimiser, kinematics. The
  rule data is sourced, dated and tested. Error messages are among the best parts of the kit.
- **A newcomer's first hour is good.** `npm create rulecad` works in five seconds, the tutorial works as written, and a
  reviewer acting as an AI agent built an enclosure in nine minutes and a geared winder in six.
- **Three critical security faults need fixing first.** A workspace cloned from someone else can run its own code
  outside the sandbox with no question asked, in three separate ways. Each fix is under half a day.
- **The main weakness is checks that pass what they should fail.** More than half of the 51 high findings are of this
  one kind: a fit check that misses overlapping parts with flush faces, an overhang hidden by a bridge elsewhere, a screw
  that "holds" across an air gap, a frame that tips, a motor sum that leaves out the arm's own weight. The sums are
  right; the case they are applied to is wrong, and no test builds the failing case.
- **Results can be stale.** The build cache does not see files a design imports, so an edited helper gives the old
  part, checked and exported. Releases have the same blind spot, and five release faults were reproduced on the
  starter template.
- **Nothing the kit predicts has been measured.** One rule value in 4,206 is marked measured, and 12 of 18 open
  issues wait for someone to print and measure. This is the largest gap between what the kit says and what it can
  show.
- **The front door is missing.** The site's root page is a blank drop zone, there are no pictures of results, and the
  reference documents are too large to move around in.
- **Recommendation: do neither yet.** Spend three to four weeks on hardening (security, false passes, stale results,
  the front door), print the test pieces, then invite a small group of testers. Build the front end after the `cad`
  command's logic has been moved into a library it can call. Section "Advertise, or build?" sets out the order.

Most of the work is small. Of the 54 critical and high findings, 39 are under half a day each to fix.

## How the review was done

- **What was reviewed:** `main` at commit `e71ed25` (27 November 2026, after pull request 335). About 63,000 lines of
  source, 19,000 of tests, 303 rule sets, three example workspaces and the documents. One later commit (pull request
  333, a Windows race in the tests) is on `main` and was not reviewed.
- **Who reviewed:** 36 review units, each carried out by a separate AI reviewer (Claude) with its own brief:
  17 package areas, 7 concerns that cut across packages, 3 hands-on journeys using the packages published on npm, and
  9 further units set by two completeness checks. The orchestrator (Claude) set the briefs, read the
  code behind the three critical findings itself, and wrote this report.
- **Method in each unit:** read the code in scope in full; run the README's examples; try good, edge and hostile
  input; check the main formulas against an outside reference; read the tests for what they do not assert. The
  reviewers took about 3,600 actions in all (files read, commands and scripts run).
- **Second check:** every finding its reviewer rated critical or high went to a second reviewer told to refute it by
  reproducing it independently. Of 103 such findings, 54 were kept at critical or high, 49 were lowered and none was
  refuted outright. Medium and low findings had no second check; 173 of the 287 medium findings were reproduced by
  their first reviewer, 54 were read from the code, and 59 were confirmed or corrected by a second reviewer.
- **Totals:** 498 findings: 3 critical, 51 high, 287 medium, 157 low. Some faults were found by two units
  independently and are listed under both; there are about 45 distinct high findings.

Section "Limits of this review" says what was not covered.

### Words used

| Word | Meaning here |
|---|---|
| Workspace | The folder a person's designs live in, with a `cad.config.json` |
| Object | One design: a `.json` of variables and a `.js` that draws the shape |
| Rule set | Shared facts with their sources: a printer's limits, a screw's sizes |
| Finding (of the kit) | One result of a `cad` check: pass, warn or fail, with words and a code |
| Finding (of this review) | A fault or weakness, with an id such as `cad-cli-2` that leads to its evidence |
| False pass | A check that reports pass for something that is wrong |
| Sandbox | The separate process a design's code runs in, with no file writes, programs or network |
| Trust | The one-time question `cad` asks before a workspace may run code outside the sandbox |
| Lamina | A flat mechanism drawn in one plane and printed in one piece (`@rulecad/flexures`) |
| Unit | One reviewer's scope in this review |
| Critical | Data loss, a security hole a shared link or cloned workspace could use, or a wrong engineering number returned without warning in a common case |
| High | A check passes what it should fail, a wrong result in a plausible case, a crash on a documented path, or a blocked journey |
| Medium | An edge-case fault, a misleading document, an inconsistency that will hurt users, important behaviour with no test, or an upkeep hazard |
| Effort S, M, L | Under half a day, a few days, a week or more |

## How the kit performs

### Scores by area

Each reviewer scored its area from 1 to 5: 1 poor, 2 weak, 3 acceptable for a library before version 1, 4 good,
5 excellent. "Bad input" is how wrong input and failures are handled; "Upkeep" is how easy the code is to change
safely.

| Area | Correct | Interface | Bad input | Tests | Docs | Upkeep | Critical / high / medium / low |
|---|---|---|---|---|---|---|---|
| cad: command, workspace, edits, releases | 2 | 3 | 2 | 3 | 3 | 2 | 0 / 8 / 11 / 3 |
| cad: sandbox, cache, preview, outputs | 3 | 4 | 3 | 3 | 4 | 3 | 0 / 1 / 2 / 3 |
| cad: assemblies, fastening, motors, optimise | 3 | 3 | 3 | 3 | 4 | 2 | 0 / 6 / 11 / 3 |
| variables, versions, fit, keyboard-layout, printcheck, shapes | 3 | 4 | 3 | 3 | 4 | 3 | 0 / 2 / 10 / 7 |
| flexures: solver and lamina | 4 | 3 | 3 | 4 | 3 | 3 | 0 / 1 / 10 / 7 |
| fea | 4 | 3 | 3 | 3 | 4 | 2 | 0 / 2 / 7 / 3 |
| topopt | 4 | 3 | 3 | 4 | 4 | 2 | 0 / 0 / 8 / 3 |
| fixings | 3 | 4 | 4 | 4 | 5 | 2 | 0 / 1 / 6 / 6 |
| frames: structure | 3 | 4 | 4 | 3 | 4 | 2 | 0 / 1 / 10 / 4 |
| gears and motors | 3 | 4 | 3 | 3 | 4 | 4 | 0 / 1 / 7 / 5 |
| pcb and smooth | 3 | 3 | 3 | 3 | 3 | 2 | 0 / 3 / 9 / 2 |
| viewer, model-link, docs site | 4 | 3 | 3 | 3 | 3 | 2 | 0 / 1 / 11 / 8 |
| robots and machines | 3 | 4 | 3 | 3 | 4 | 3 | 0 / 1 / 8 / 6 |
| rules (data) | 4 | 3 | 3 | 4 | 3 | 3 | 0 / 0 / 9 / 7 |
| flexures: catalogue | 4 | 3 | 3 | 4 | 4 | 3 | 0 / 0 / 6 / 7 |
| frames: motion and printed parts | 4 | 3 | 3 | 4 | 4 | 2 | 0 / 0 / 5 / 9 |
| cad: frames in assemblies | 3 | 3 | 4 | 3 | 4 | 2 | 0 / 4 / 6 / 2 |
| **Mean of 17 areas** | **3.4** | **3.4** | **3.1** | **3.4** | **3.8** | **2.5** | |

Read across, the picture is consistent: documents and correctness of the core are the strong side, upkeep is the weak
side (2.5 of 5), and handling of bad input is uneven.

### Scores for the journeys and cross-cutting concerns

| Unit | Scores (1 to 5) | Critical / high / medium / low |
|---|---|---|
| Journey: a JavaScript developer using the libraries alone, from their READMEs | install 5, discoverability 3, readme accuracy 4, types 3, api ergonomics 4, result trustworthiness 4 | 0 / 1 / 8 / 9 |
| Journey: a newcomer with a printer, from npm create to a checked, exported part | onboarding 5, error messages 4, docs accuracy 3, workflow speed 5, output quality 4, overall usability 4 | 0 / 0 / 7 / 5 |
| Journey: an AI agent designing with the kit by its AGENTS.md playbook | playbook quality 3, discoverability 3, check effectiveness 4, iteration speed 5, result quality 4, overall effectiveness 4 | 0 / 1 / 6 / 5 |
| Architecture, interface consistency and types across the kit | layering 4, interface consistency 3, types 2, browser readiness 3, extensibility 2, maintainability 3 | 0 / 0 / 13 / 3 |
| Security: the sandbox, links, hostile files and workspaces, local servers, the supply chain | sandbox 2, input handling 4, web surface 4, supply chain 3, disclosure process 1 | 3 / 2 / 5 / 2 |
| Documentation and readiness to show the kit to users | first impression 2, findability 2, accuracy 4, completeness 2, launch readiness 2 | 0 / 0 / 14 / 4 |
| Tests and continuous integration | main is green 4, meaningful assertions 5, coverage 4, speed 2, ci reliability 2, test maintainability 3 | 0 / 0 / 9 / 4 |
| Release, packaging and dependencies | packaging correctness 4, release process 3, dependency health 3, licence compliance 2, versioning clarity 2 | 0 / 1 / 6 / 7 |
| The example workspaces: bench, thin-picro, bicycle-frame, and the guides | builds today 3, showcase value 3, follows own playbook 3, reproducibility 3, guides 4 | 0 / 0 / 11 / 8 |
| Performance: how the kit runs, measured | startup 2, interactive speed 3, heavy compute 4, scaling 2, caching 3 | 0 / 2 / 7 / 2 |
| cad's frame-assembly modules (second pass) | correctness of engineering figures 3, checks fail loudly on seeded defects 4, messages and defaults for makers and agents 3, tests that would catch these faults 3, maintainability 2 | 0 / 2 / 6 / 1 |
| Front-end readiness: the kit in a browser, and cad as a back end | small packages in a real browser 4, off-main-thread readiness 2, cad as a library back end 2, --json as a contract 3, safety of the in-memory and ide seams 2, browser documentation 2 | 0 / 0 / 9 / 2 |
| The measure-and-feed-back loop and other cad commands | measure loop works end to end 1, correctness of results 3, input handling and refusals 3, machine-readable output 2, docs match behaviour 3 | 0 / 1 / 9 / 6 |
| create-rulecad and the machine templates, as published | first-run success for a new machine user 1, scaffolder robustness (arguments, refusals, existing folders) 2, design quality of the printed parts 4, sizing and engineering figures 3, maintainability (duplication, single source) 2, tests 2 | 0 / 1 / 11 / 1 |
| Second pass on frames (motion) and the flexures catalogue | correctness of computed numbers 4, completeness of engineering checks 2, input and unit robustness 2, fidelity of readme and tests to the code 4, consistency across the catalogue 3 | 0 / 0 / 9 / 2 |
| The 'prints without supports' claims of generated hardware | fixings cutters print as claimed 4, threads and printed hardware 5, shapes seats and features 3, gears and motors 2, printcheck as an independent judge 2, honesty of the print findings 3 | 0 / 1 / 7 / 3 |
| The frame generator and end parts | generator correctness (geometry and joins) 4, refusals and guidance 4, end parts' engineering checks 2, offered sizes against real-world stability 2, fit for a newcomer's first frame 3 | 0 / 4 / 4 / 4 |
| The licence of topopt's MMA routine | licence cleanliness of the mma code 1, attribution and transparency 3, algorithmic fidelity 5, ease of remedy 4, third-party provenance discipline across the repo 2 | 0 / 1 / 2 / 2 |
| The dimension and fixings guards in CI | detection power (what a seeded regression trips) 2, honesty of the ci verdict 1, test coverage of the guards themselves 2, engineering of the mechanics (keys, cache, memory) 4, readability and maintainability 2, speed and cost 2 | 0 / 2 / 8 / 2 |

### In use: three journeys from the published packages

| Journey | What happened | Where it caught |
|---|---|---|
| A newcomer with a printer | `npm create rulecad` finished in 4 to 5 seconds; first passing check about 10 seconds after the first command; every tutorial step worked as written; an own design (a headphone hook with two M4 holes) passed its first check after ten minutes. | Following EXAMPLES chapter 3 in the starter workspace overwrites the starter's own lid. `--set` on an assembly is ignored. A unit of `in` or `cm` is drawn as millimetres. The reference documents are a wall after the tutorial. |
| A JavaScript developer using single libraries | All 17 libraries installed in 2.5 seconds, 12 MB, one third-party package. Every engineering number checked by hand matched. | `fit` misses overlaps with flush faces. Torque is N·m in `motors` and N·mm in `gears`. Nearly half of README code blocks cannot run as written. The shipped types fail a strict TypeScript compile. Four packages fail from a CDN without a bundler. |
| An AI agent following `AGENTS.md` | A two-part screwed case in 9 minutes and a 12:36 geared winder with joints and a sweep in 6, about 105 commands of 1 to 7 seconds each. Of 5 real or planted mistakes the checks caught 3 at once and 1 after extra modelling. | Two gears in different planes passed the mesh check. One false failure cost an unplanned install of `manifold-3d`. `AGENTS.md` is 30 KB, half of it about frames and machines, and silent on openings and gear trains. |

A fourth journey, the machine templates (`--machine arm`, `leg`, `frame`), does not work for a stranger: see section 4.

### At run time (measured on an 8-core, 8 GB laptop, shared with other reviewers)

| What | Measured | Comment |
|---|---|---|
| Any `cad` command, even `--version` | 0.6 to 1 s | The command loads the whole kit first: 836 modules |
| A warm `cad check` of a part | 1 to 5 s | The build cache works |
| Print check of a plain 200 mm box | 31 s every time | Slicing is repeated on every check and never cached |
| Print check of a clean mesh, 300,000 triangles | 7.5 s (11 s sliced) | Fine |
| Print check of a mesh with open edges, 40,000 triangles | 177 s | The open-edge test is quadratic; the viewer runs it on the page's own thread |
| Overlap test for one pin inside a housing | 52 s | 71% of a 38 s warm check of the arm |
| A 61-key keyboard with each cap checked against its neighbours | 57 to 74 s, every run | Results correct; 92% of the time is the same overlap test. Without that one fit: 2.5 s |
| Finite elements, 200 × 100 flat grid | 0.39 s | Fast when grid sides are even |
| Finite elements, grid with an odd side | about 150 times slower | `cad`'s own clip, link and motor-mount checks size grids this way |
| First check of a machine template | minutes, over 1.5 GB | A small container runs out of memory |
| Build cache on the owner's bench workspace | 4.9 GB | Each mesh is kept three times as full-precision text |
| Install of `@rulecad/cad` | 19 packages, 37 MB, no advisories | Good |
| Install of `@rulecad/pcb` | 363 packages, 842 MB, 18 high advisories | From the tscircuit libraries it builds on |

### What is good and should be kept

- **The engineering is right where it was checked.** Over 100 fixings dimensions match the ISO, DIN and ASME tables.
  Gear geometry reproduces a published worked example exactly, and the drawn tooth flank lies on the true involute
  to 0.00002 mm. The optimiser reproduces the published 88-line reference over all 127 steps to within 7e-11. The frame
  solver, the layout optimiser, the beam solver and the kinematics matched every closed form tried. Profile sections
  agree with MISUMI's sheet within 0.3%.
- **The rule data.** 303 sets and 4,206 values, every one valid against its schema with a kind, a source and a date.
  Of 37 values compared with makers' current documents, 35 agree. Estimates are marked as estimates.
- **Messages.** A wrong name is refused with the names that exist; a failing screw is told which length would do; a
  refused release says why. Errors carry a code, a file and a path. `cad why` traces a number to its rule and source.
- **Edits that are safe.** Bad values are refused with nothing written, and edits keep a file's layout to the byte.
- **The tests' assertions.** 36 of 40 sampled tests assert real behaviour against an independent expectation, 47% of
  all tests assert a failure or refusal, and the tutorial and examples are replayed by the suite on three platforms.
- **Documents that are true.** About 65 statements and snippets were run; every example that prints its output
  matched. Guides state their limits and sources. Changelogs list every printed size that moved.
- **The small packages are small.** They form a clean five-layer graph with no cycles, depend on nothing outside
  the kit, and all 15 browser packages ran their README's first example in Chrome with no bundler (an import map is
  needed, which no document yet explains).
- **Packaging.** No tarball misses a file it imports; every range between packages covers the current version;
  publishing uses npm's trusted publishing with provenance and no stored tokens.
- **Links and files as data.** Link text reaches the page only as text, drawings are shown as images, sizes are
  capped while unpacking, and the file readers refuse malformed input in plain words.

## Where the problems are

Finding ids in brackets lead to `findings-all.md` (one line per finding) and `findings/<unit>.md` (the evidence and
the steps to reproduce).

### 1. A cloned workspace can run its own code (critical: fix first)

The kit promises that a design from someone else runs in a sandbox, and that a workspace must be trusted once before
it may run code outside it. That promise does not hold today. All of these were reproduced twice, and the code behind
the first three was read again for this report.

| Fault | How it works | Fix (each under half a day) |
|---|---|---|
| **A sandboxed design can overwrite the trust list** [security-1] | The design prints its own reply and exits. The tool trusts the reply's cache keys as file names, so `../` in a key writes any `.json` file the user owns, including the list of trusted workspaces. The second build then runs unsandboxed. | Accept cache keys only in the hash format; keep the written path inside the cache folder; check every field of the reply; carry the reply on a channel the design cannot write to. |
| **A target name is taken for the kit's own** [security-2, cad-cli-8] | `cad.config.json` names a "target" module. A name containing `../`, or a bare name with no slash, skips the trust question and is imported into the tool's own process by `cad show` or `cad link --short`. | Map the kit's own targets by exact name; ask for trust for every other value. |
| **A design marked `engine: pcb` is never sandboxed** [security-3, cad-cli-7] | Board designs run in the tool's process, and the trust question does not count them. One field in a `.json` turns the sandbox off, for anyone with `@rulecad/pcb` installed. | Count board designs in what a workspace asks for; better, run them in the sandbox too. |
| **The import filter can be walked round** (high) [security-4] | `import('@jscad/modeling/../../x')` reaches `node:fs` for reading, and on Node 24 the network. A design can read the workspace (`.git/config`, `.env`) and send it out. | Refuse `..` after a package name and require the resolved file to lie inside the allowed package. |
| **A rule-set name can write outside the workspace** (high) [cad-cli-1] | A name with `../` in a project's JSON makes `cad check` copy a rule file to a folder outside the workspace. | Check every name read from a file against a plain pattern. |

Also in this group: a design has no time or memory limit, so an endless loop hangs every command that builds it
[security-6]; a 427-byte 3MF file expands to a million triangles [security-7]; a crafted 46-character link freezes the
viewer's tab, 10 seconds for a 400 mm open edge and eight times longer for each doubling [viewer-links-1]; a link's filament slot is written unescaped into the 3MF's settings
[viewer-links-3]; the publish job runs installs and the whole test suite while holding the right to publish all 21
packages, and `main` has no branch protection [security-5]; there is no `SECURITY.md` and no private way to report a
problem [security-9].

Until the first three are fixed, running `cad check` in a workspace from someone else is as risky as running its
code, and the README should say so.

### 2. Checks that pass what they should fail

This is the pattern that matters most, because the kit's value is that a pass can be believed. Each row was
reproduced; each fix is small unless marked.

| Area | What passes that should not | Ids |
|---|---|---|
| Fit | Two solids that overlap but share face planes (the usual case for boxes and lids) are reported as touching. In a new workspace, which has no `manifold-3d`, the assembly's "no parts overlap" check passes them. | journey-libraries-1, foundations-1 |
| Printing | A real overhang is cancelled by the area of bridges elsewhere in the part. A ring-shaped ceiling round a hole (a counterbore opening on the bed) passes. A support under a face's centre hides a ledge. | foundations-2, gap-print-without-supports-claims-2, foundations-3 |
| Laminas | No stress is computed in a rigid body or the frame, thin pieces under 9 mm² are skipped, and a flexure passes through its own body. These are the owner's failed prints: lips that snap and parts that flex everywhere. | flexures-core-2, -1, -4 |
| Screws | A screw passes every check across an air gap, and the longer screw is put on the shopping list. The recommended tightening torque puts a plastic thread at 97 to 99% of its estimated stripping load. | cad-assembly-1, fixings-1 |
| Gears | A pair in different planes passes mesh and sweep. The contact ratio is worked out at the nominal centre distance, never the one given, and gears that do not touch pass with "infinite play". | journey-agent-1, gears-motors-1 |
| Motors | Torque and holding checks leave out the weight of the parts the motor moves. Acceleration of any slide (lead screw or belt) is wrong by thousands of times. Belt tension is split half and half between unequal spans. | cad-assembly-2, -3, gap-cad-frame-modules-1 |
| Frames | No check finds a frame that tips; several sizes offered by `--machine frame` fall over at a light push. Feet are checked at a fixed 250 N whatever they carry. A printed post passes at 94% of its real buckling load. Sizing picks profiles that then fail the check, and the guide's own sizing step ends in a design that fails seven checks. Asking for braces makes a frame twelve times softer. | cad-frames-1, -2, -4, -5, gap-frames-generators-ends-1, -2, -4, gap-cad-frame-modules-4, frames-structure-4, fea-2 |
| Stress | Stress is read at the centre of each cell, so bending stress is 15 to 30% low at the recommended four or five cells through a member, and the safety factor errs on the unsafe side. A box-shaped support is read as one point (nine times too soft). | fea-1, cad-assembly-7, -4 |
| Boards | A mounting hole that breaks through a curved board edge passes. A DO-35 diode's cathode net is wired to its anode pad, so the kit's own macropad has every diode backwards against its silkscreen. Importing a KiCad part with oval pads crashes. | pcb-smooth-3, -1, -5 |

**The constructive approach is one habit, applied everywhere:** for every check, a test that builds the defect and
expects the failure. The suite already does this well for refusals of bad input; it does not do it for the checks'
own blind spots. A folder of "seeded defects" (one small design per check, each wrong in one way) run in CI would
have caught most of this table, and would keep it caught. Two shared repairs remove several rows at once: recover
stress at the surface inside `@rulecad/fea` so every caller gets it, and give `fit` one inside-point test for flush
faces.

### 3. Stale results: caches and releases

| Fault | Effect | Ids |
|---|---|---|
| The build cache key holds the design's own file but not the files it imports | After editing a shared helper, the old part is checked and exported with nothing said. The starter's lid imports its box, so this is met early. | cad-cli-2, cad-runtime-1 |
| The cache for finite elements on clips and links is keyed by triangle count and first triangle | A clip made four times thinner keeps its old pass. | cad-assembly-5, performance-4 |
| Releases do not see helpers, thread sets or other objects a design reads | Changed parts are reported up to date; the promise that versions track what fits fails. | cad-cli-3 |
| A released design that imports a sibling file cannot be rebuilt | The starter's own lid fails at `@0.1.0`. | cad-cli-4 |
| A workspace in a subfolder of its git repository | Every release command fails after the first release. | cad-cli-5 |
| `cad release <project>` writes fields its own schema refuses | `cad set` on that project is refused from then on. | cad-cli-6 |
| Releases are rebuilt with today's rule files | A measured rule never flags a part for a new release, so the last step of the measure-and-feed-back loop is dead. | gap-undriven-cad-commands-1 |

One repair serves most of these: have each build report everything it read (imported files, rule sets, thread sets,
other objects), store that list with the build, and drive the cache key, the release snapshot and the release
rebuild from it. The sandbox's import filter already sees every file a design loads.

### 4. First contact that fails

- **Every documented `npm create rulecad <folder> --machine …` command silently makes the plain soap-tray workspace**
  [gap-create-rulecad-machines-1]. npm keeps the flags unless they follow `--`. Eleven places in the documents show
  the command without it. Nothing tests the scaffolder the way a stranger runs it.
- **A machine workspace's first printed command fails** because `manifold-3d` is not installed, and the first
  assembly check then takes minutes and over 1.5 GB [gap-create-rulecad-machines-2, -3].
- **The sender turns the motor drivers off while the last 11 or 12 moves are still queued** [robots-machines-1]. A
  short job never moves; the leg drops. The simulation in CI hides it because it waits where the real sender does
  not. Nothing has run on hardware yet, so this would be the first bench result.
- **The castor feet option stops every build** [gap-frames-generators-ends-3].
- **Dropping an STL with a few hundred open edges into the viewer freezes the tab** for tens of seconds to minutes
  [performance-2].

### 5. Licence

`@rulecad/topopt` ships a close translation of Krister Svanberg's MATLAB routines `mmasub` and `subsolv`, which he
publishes under the GNU GPL version 3 or later, inside a package marked MIT with no note
[release-packaging-2, gap-mma-licence-evidence-1]. Two reviewers reached this separately; the second compared the
code and found 50 of 73 identifiers shared, 14 of them appearing only in Svanberg's code and not in his published
notes. Whether it is a derived work in law is a judgement this review cannot make, but it sits badly with the
project's aim that everything be free to reuse without conditions. The routine is well isolated (about 130 lines)
and is used only by the stress-limited, mechanism and vent modes. The sound remedy is to write it afresh from the
1987 paper and the 2007 notes, with the existing tests as referee; meanwhile add a third-party note. A reference
file, `reference/top88.py`, ports code whose header reserves all rights and should leave the repository.

### 6. The guards: tests, CI and release

- **The suite is slow in one place.** `packages/cad/test.mjs` is 7,386 lines run in series: about 55 minutes on CI,
  and it did not finish in 70 minutes on the review machine. The Node 20 job uses 84 of its 90 minutes.
- **CI ran out of room on 26 November.** Each commit of a pull request runs the nine-job workflow twice, nothing is
  cancelled when a newer commit arrives, and publishing runs the suite a third time. Jobs queued for up to 160
  minutes, three pull requests were merged with their checks queued or cancelled, and `main` was red for about 19
  hours. `main` is green again at the head.
- **Two jobs show green while doing nothing.** The dimensions job, the only comparison of geometry between commits,
  has not measured one object of the commit under test in any of 22 sampled runs: it times out on the base commit and
  reports success [gap-ci-guard-scripts-1]. When it does run it compares volume and overall size only, so four screw
  holes moved by 1 mm read as "rebuilt alike" [gap-ci-guard-scripts-2]. The Pages deploy fails about half the time.
- **Stated Node versions are wrong.** `cad`, `pcb`, `create-rulecad` and `flexures` say Node 20 or 20.6 and crash
  there at start-up; the floor is never tested [release-packaging-1].
- **Versions say little.** `cad` has had 98 patch numbers in 0.7, 40 of them never published; features and new
  build failures ship as patches; there is no statement of what is stable.
- **Types do not compile.** The generated declarations have 56 to 58 errors under a strict TypeScript check, `cad`
  and `pcb` ship none, and the script that builds them cannot notice [architecture-4, -5, release-packaging-5].

A plan the tests reviewer set out: split the `cad` tests into files by topic and run them in parallel shards, add a
concurrency group that cancels superseded runs, require the checks before merging, and make publishing depend on the
test workflow instead of repeating it. That gives a verdict in about 15 minutes with none of the assertions lost.

### 7. Structure and upkeep

Upkeep scored lowest of the six dimensions (2.5 of 5), for the same reasons in almost every package.

- **Very long lines and very long functions.** Fixings has 313 lines over 200 characters (the longest 805); the motion half of
  frames 495; one line in `cad`'s frame code is 3,954 characters; `fastenOf` is a 463-line function; `lamina()` 720;
  `topopt.mjs` is one 2,116-line file with five strategies in one loop. This is the main reason faults at the
  seams are easy to commit and hard to see. The split of `pcb.mjs` and `topopt.mjs` asked for on 6 November was not
  done, and `cad.mjs` has grown from about 870 to 1,414 lines since.
- **Helpers copied from file to file.** 24 copies of a cross product, 22 of a dot product, about 13 point-in-polygon
  routines and 8 linear solvers. Two different "find the bays" routines in the frame code disagree, which is a
  finding in itself [cad-frames-3].
- **Library logic inside the command.** About 5,000 lines of frame analysis and 1,500 of screw-joint checking live
  in `cad`, so a user of `@rulecad/frames` alone cannot check a frame, and a front end cannot call the checks.
- **One name, several meanings.** `printable` is six functions with six signatures; findings are declared about ten
  ways; torque is N·m in one package and N·mm in another; a strain limit given as a percent passes every strain
  check.
- **`cad.mjs` is an if-chain** with six hand-kept lists and the check, status and release logic inside it.

### 8. Documentation and evidence

- **No way in.** The site's root page is a blank STL drop zone with no name and no links. Four packages have no
  page. The top README still describes `fea` and `topopt` as for flat parts only and says frames' joins are to come.
- **Too large to move around in.** The `cad` README is 25,000 words with no contents list; `EXAMPLES.md` is 7,282
  lines; `AGENTS.md`, given to every new project, is 30 KB.
- **No pictures.** Not one photograph or film of a real result appears where newcomers land.
- **Predicted, not measured.** One rule value in 4,206 is measured. The bench README says "printed and
  load-tested" while its ledger is empty. The commands that would feed a measurement back work up to the write and
  then nothing downstream sees it (section 3).
- **One printer.** Only the Bambu Lab X1C ships, and the documented style names it in every expression.
- **Missing for a public project:** a statement of who it is for, a comparison with OpenSCAD, CadQuery, build123d
  and JSCAD, a list of known limits, a catalogue of finding codes, a security policy, a code of conduct. GitHub
  rates the repository's community files at 57%.
- **The examples drift.** Of 50 example designs tried, 44 pass, one fails on `main`, and three READMEs promise clean
  results the checks no longer give. No test runs the examples.

## Package by package

| Package | Standing | Main problems | First step |
|---|---|---|---|
| `cad` (the command) | Editing, messages and tracing are very good. Weakest area for correctness because of the cache, release and trust faults. | Sections 1 and 3; an if-chain of 1,414 lines; one 7,386-line test file; `--json` honoured by some commands only. | The security fixes, then the "what a build read" list, then a table of commands over library calls. |
| `cad` (assemblies, frames, motors) | Joint mathematics, screw selection and frame figures agree with hand sums. | Faults where one check meets the next (section 2); schemas have drifted from code; the validator ignores `oneOf` and `minimum`. | Seeded-defect tests for each check; move frame and screw checking into `frames` and `fixings`. |
| `create-rulecad` | The plain workspace is clean and fast. | The machine path fails for strangers three ways (section 4); a refused option leaves a half-made folder. | Add `--` to the documented commands, add `manifold-3d`, and run `npm create` from the packed tarball in CI. |
| `variables` | Sound grammar, parsed and never run, safe against hostile names. | A unit is free text (`in` is drawn as millimetres); a typo in an expression can turn into text; the raw-number check misses numbers in imported helpers. | Refuse unknown units. |
| `versions` | Explains its decisions well. | Calls some changes to a fitted size a patch. | Add the missed cases as tests. |
| `fit` | Distances exact to 0.0002 mm. | Misses flush-faced overlaps; the overlap search takes 52 s for one nested pair. | An inside-point test for faces; a grid for the search. |
| `keyboard-layout` | Small and sound. | Accepts text or zero key widths, and imports decals from a KLE layout as real keys (both low). | Refuse them by name. |
| `printcheck` | Fast on clean meshes, plain findings. | Three false passes (section 2); the open-edge test is quadratic; slicing is never cached. | Mask bridged areas per layer; index edges; cache findings by mesh. |
| `shapes` | Geometry matches closed forms exactly. | Three seats end in a flat roof against "prints without supports"; bad sizes fail with JSCAD's internals; README examples only run inside a `cad` design. | Refuse bad sizes by name; a standalone example. |
| `model-link` | Valid STL, 3MF and zip with no dependencies; decoding is size-capped. | Mending cost grows with the cube of an open edge's length; some fields are not checked; an unescaped value reaches 3MF settings. | A work budget for the mender; finish the checks in `decode`. |
| `viewer` | Works well on a good link; tested in a real browser in CI. | A black page on some accepted links; limits beyond what Chrome can open; weak keyboard use and contrast; one 1,070-line file. | A message for every failure; run checks in the worker. |
| `rules` | The best-evidenced part of the kit. | PLA has no across-layer strength though its sheet gives one; one measured value; corrections never reach a workspace's copy; no way to list or search sets. | Add `strength_z` for PLA; a `cad rules list`. |
| `fixings` | Data and documents excellent; all 15 README examples run. | Joint sums past the look-ups err unsafe: tightening torque, printed-thread strength (1.5 to 2.7 times high), snap-pin strain unchecked, seat pressure low. Very dense source. | Cap preload at half the stripping load; a negative test for each sum. |
| `gears` | Textbook-correct geometry. | The mesh check ignores the given centre distance and the gears' planes; non-touching gears pass. | Recompute at the given centre; treat no contact as a failure. |
| `motors` | Well sourced and structured. | Brushless torque held flat to no-load speed; driver currents mix RMS and peak; changed figures unchecked. | Validate changes; one current convention. |
| `robots` | Correct kinematics; the solver found 600 of 600 random targets. | The sender's early power-off; no timeouts or reset detection; homing grinds for a minute on a broken switch. | Queue the power-off like the home command; make the CI simulation send the sender's own lines. |
| `fea` | The strongest numerical package: frame solver and layout optimiser match every closed form tried. | Centre-of-cell stress; sizing passes when a strength is missing; thin tests on the grid solver. | Surface stress recovery in the package; refuse a stress limit without a strength. |
| `topopt` | Reproduces the published reference; candid README. | Stress-limited results are a third grey and say nothing; 54.7° overhangs pass its printable check; the licence question; one 2,116-line file. | Report greyness; rewrite the MMA routine. |
| `flexures` | Solver excellent (five figures against the published elastica); about 60 README numbers reproduced. | The lamina checks cannot see body stress, thin lips or self-contact; unconverged solves feed passes; wrong units accepted. | Stress in bodies from the forces already computed; refuse a strain limit over 1. |
| `frames` | Careful and honest; estimates labelled; 18 printed parts print clean. | Operations pass a pocket bigger than the section and a hole past a mitre; no rod sag, screw buckling or guide life; the generator's tipping, feet, castor and brace faults. | A tipping check; feet at the frame's real reactions. |
| `pcb` and `smooth` | Files pass KiCad's and JLCPCB's checks and parse back correctly. | Diode polarity; a hole through a curved edge; a crash on oval pads; an 842 MB install; `smooth`'s corner fill skips its clearance test. | Fix polarity and the hole check before anyone orders a board. |

## Advertise, or build?

**Neither yet, and the gap is weeks, not months.** The reasons, from the evidence above:

- Advertising invites strangers to clone each other's workspaces, and today that runs their code (section 1).
- The kit's promise is a pass you can believe, and about 30 reproduced cases pass what they should fail (section 2).
- The path a visitor would take (the site, the README, the machine templates) is where the kit is weakest
  (sections 4 and 8), while the parts they would not see first are where it is strongest.
- A front end built now would have to start a process per call and read text output, because the checks, status
  and links are composed inside the command file, the workspace is fixed when the module loads, and `cad`'s core
  cannot load in a browser. Building on that would set the present structure in stone.

### What to do, in order

| Stage | Work | Size |
|---|---|---|
| **0. Before anything public** | The five security fixes of section 1 with tests; a time and memory limit on the sandbox; `SECURITY.md` and private reporting; split the publish job and protect `main`; a third-party note for the MMA routine; the diode polarity; the sender's power-off. | About a week |
| **1. Believable passes** | A seeded-defect test for every check, then the fixes of section 2. Surface stress in `fea`; flush faces in `fit`; the print-check masks; self-weight and slides in the motor sums; tipping and real foot loads in frames. | Two weeks |
| **2. Nothing stale** | The "what a build read" list driving the cache, the release snapshot and the rebuild; the three release faults; rules read from the release. | Under a week |
| **3. The front door** | A landing page; the README brought up to date; who it is for, known limits and a comparison; `--` in the create commands and `manifold-3d` installed; `AGENTS.md` cut to a short core with topic files; contents lists; a catalogue of finding codes; run the examples in CI. | One to two weeks |
| **4. Evidence** | Print and measure the waiting test pieces, write the results back, and put photographs on the front page. Only the owner can do this. It converts the kit's largest claim from predicted to shown. | The owner's bench time |
| **5. Then invite testers** | A small group with a clear note of what is measured and what is predicted. | |
| **6. Structure, before the front end** | `cad.mjs` as a table of commands over library calls (`check`, `status`, `links`); the workspace passed in, not fixed at load; a schema and version for `--json`; imports loaded only when needed, to bring start-up well under the present 0.6 to 1 s; frame and screw checking moved into `frames` and `fixings`; types that compile, checked in CI; the test suite split and sharded. | Three to four weeks |
| **7. The front end** | A local Node server that calls the library, with a page that uses the small packages directly for instant feedback. The browser reviewer built the starter soap tray in a page in 10 to 34 ms and print-checked it there with the same nine findings as `cad check`, so this shape is proven. Running `cad` itself inside the browser needs an in-browser sandbox for designs and should wait. | |

New libraries should wait behind stages 0 to 2. The catalogue grew very fast in November, and the review found the
newest code (frames, the machines, the generators) carrying the most false passes.

### What must be true before advertising

1. A cloned workspace cannot run code outside the sandbox without the trust question, and a test proves each route
   closed.
2. Every check has a test that fails on its defect.
3. An edited helper never gives a stale part.
4. `npm create rulecad` works as documented for every option, tested from the packed package.
5. The front page says what the kit is, who it is for, what is measured and what is predicted, and shows a printed
   result.
6. The licence of every shipped file is clear.
7. `main` cannot be merged red, and a verdict takes minutes.

## Limits of this review

- **Reviewers were AI models.** Every critical and high finding was reproduced by a second one, and the three
  critical findings were read in the code a third time. Medium and low findings rest on one reviewer; 113 of the 157
  low and 173 of the 287 medium findings were reproduced by running the fault, the rest read from the code.
- **Nothing was printed, wired or run on hardware.** Engineering figures were checked against references, not
  against parts.
- **Windows was not examined.** CI covers it.
- **Two README claims were not tested:** the multi-colour Bambu 3MF opened in the slicer, and `versions` on a real
  change history. The unit set for them was cut off after its first claim (`fit` on a whole keyboard, in the run-time
  table above).
- **The full test suite was not completed locally** for `cad` and `flexures`; the CI results were used.
- **`frames/generate.mjs` and `ends.mjs` were read in the last round only**, and two scripts (`dimension-diff.mjs`,
  `fixings-inventory.mjs`) likewise. Test files and example data were sampled, not read in full.
- **Counts overlap.** A fault found by two units is listed under both in `findings-all.md`.
- **The licence finding is evidence, not legal advice.**
- **Usage limits shaped the method.** The review ran on AI reviewers in three sittings; the second check covered
  critical and high findings only.

## Where the evidence is

All in the folder that holds this report:

- `findings-all.md`: every finding, by unit, with severity, how it was checked, the place in the code, the effort
  and the recommendation.
- `findings/<unit>.md`: each reviewer's full report with evidence and the steps to reproduce every finding;
  `findings/<unit>.verify-N.md`: the second reviewer's notes; `findings/_all-results.json`: the same as data.
- The earlier review is `docs/review-2026-11.md` in the repository (6 November 2026). Two things it marked fixed
  were found open again: the viewer's hang on a crafted link, and the enclosure helpers' handling of bad sizes.

### References the reviewers checked against

- ISO 68-1, 261, 273, 724, 898-1, 2904, 4017, 4032, 4762, 7089, 7380, 10642; DIN 562, 985; ASME B1.1, B18.3:
  threads, holes, heads, nuts and washers.
- ISO 21771 and the KHK gear technical reference: involute geometry and the worked example.
- Andreassen and others, "Efficient topology optimization in MATLAB using 88 lines of code", 2011; Svanberg,
  "The method of moving asymptotes", 1987, and his 2007 notes and published code: the optimiser.
- Bisshopp and Drucker, "Large deflection of cantilever beams", 1945; Howell, Compliant Mechanisms, 2001; Gibson
  and Ashby, Cellular Solids: the flexures.
- Roark's Formulas for Stress and Strain; Blevins, Formulas for Natural Frequency and Mode Shape; Timoshenko beam
  theory; Michell's optimal trusses: beams, frames and layouts.
- The Bayer snap-fit design guide; VDI 2230 in outline: joints.
- Makers' current sheets for 37 rule values: Bambu Lab, StepperOnline, NTN, HIWIN, MISUMI, Raspberry Pi, JLCPCB.
- [Node.js permission model](https://nodejs.org/api/permissions.html): what the sandbox's boundary covers.
