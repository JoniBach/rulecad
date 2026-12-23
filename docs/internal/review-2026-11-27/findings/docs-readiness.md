# rulecad review: Documentation and readiness to show the kit to users (docs-readiness)

Reviewer unit: docs-readiness. Repository at commit e71ed25 (27 Nov 2026), live site and npm as of the same day.
All findings were written to this file as they were found; the summary, strengths and lists below were added last.

## Summary

The documentation is accurate, honest where it goes deep, and very hard to get into. Accuracy is the standout: I
checked about 65 statements and snippets across 15 READMEs, the tutorial and create-rulecad, and every numeric output
I ran matched what the page printed (gears 7 of 7 lines, robots 4 of 4, motors 4 of 4, fixings 10 of 10 output blocks,
frames' wheel figures, fea's cantilever within 0.02% of beam theory, the tutorial's "0.295 mm" gap). The only numeric
slip was one prose figure (4.8 vs 4.7 mm). The tutorial runs end to end with the published packages in about a
minute of commands. Guides end with "Where this stops", formulas, a glossary and sources; changelogs list every
printed size that moved. That is rare and worth protecting.

What holds it back is the front door and the shape of the reference. The site's root is a blank STL drop zone with
no name and no link to the docs; four packages (fea, gears, motors, smooth) have no page on the docs site; the
top-level README still describes fea and topopt as flat-only and frames' joins as "to follow". There is not one
photograph or film of a real result, only one printer (the Bambu X1C) ships, and of 4,206 rule values exactly one is
measured, with 12 of 18 open issues waiting for someone to print and measure. The references are enormous (cad
README 25,000 words, about 110 minutes of reading, one 124 KB section; EXAMPLES 19,000 words) with no contents lists
and no heading anchors on the site. There is no interface reference, no finding-code catalogue, no comparison with
OpenSCAD, CadQuery or build123d, no security policy or code of conduct, and the GitHub community profile scores 57%.

Verdict: ready to show to a few friendly testers; not yet ready to advertise. The fixes are mostly writing and site
work (days, not weeks), plus the printing and measuring that only a person can do.

## Measurements

| What | Figure | How |
|---|---|---|
| Words in cad/README.md, EXAMPLES.md, frames, flexures, fixings READMEs | 25,205 / 18,971 / 14,173 / 12,351 / 8,085 | scratch/docs-readiness/read.mjs |
| Reading time of cad/README.md at 230 wpm | about 110 minutes | same |
| Median / 90th-percentile / longest sentence, cad/README.md | 23 / 62 / 197 words | same (vocabulary is plain: FK grade 7.7 to 11.9) |
| Contents lists in the four biggest READMEs | 0 | grep |
| Heading anchors on the docs site's cad page (222 KB) | 0 ids, 28 headings | curl + grep |
| Images in README.md, cad README, TUTORIAL, EXAMPLES, guides | 0 | grep -c '![' |
| Raster images or films tracked in the repo | 0 (39 SVG drawings) | git ls-files |
| Packages with a page on the docs site | 17 of 21 | curl status codes |
| Rule values by kind (305 sets) | spec 2,952, community 645, estimate 356, default 130, derived 122, measured 1 | script over packages/rules |
| Open issues that are print-and-measure | 12 of 18 (+#38 reports) | gh issue list |
| Exports not named in their README | 141 of 726 | scratch/docs-readiness/exp.mjs |
| Finding codes not named in any doc | 63 of 143 | grep over sources |
| README snippets with a printed output that match when run | 25 of 25 blocks (gears, motors, robots, fixings) | pairs.mjs |
| Printer rule sets shipped | 1 (x1c) | grep |
| GitHub community health | 57% | gh api community/profile |
| Tutorial, fresh install to shared link | create 6.4 s; check 4.6 s; all steps work | run in /tmp |
| Frame starter, `cad check frame/box` | 19 s, 269 lines (178 pass, 90 notes), no tally | run in /tmp |

## The three audiences: the first two minutes

- **A maker with a printer.** Lands on jonibach.github.io/rulecad: a black page saying "Drop an STL file here". No
  name, no picture, no way on. From GitHub: a text-only README whose first command block is `npm create rulecad`
  (needs Node; never says so before the block) and a table of 15 packages. They do not learn whether it works with
  their printer (it ships the X1C only), and see no part it has made. First thing they can do: drop an STL to check
  it (works, and is good), or follow the tutorial (works end to end).
- **A JavaScript developer who wants one library.** The README table and the docs site are good entry points; the
  small READMEs are short and their snippets run. They are misled by "no dependencies" (pcb has 17), meet shapes'
  examples that throw (`body`/`v` undefined), and find a fifth of exports undocumented with no API reference. fea,
  gears, motors and smooth have no site page.
- **A person designing through an AI agent.** The best served: every workspace gets AGENTS.md and a CLAUDE.md that
  includes it, `--json` on checks, schemas online (all four return 200). But AGENTS.md is 30 KB, half of it frames and
  machines, and there is no code catalogue to look findings up in. Nothing on the front page shows what a session
  looks like.

## Strengths worth protecting

- Accuracy: every runnable example with a printed output matched when run (gears, motors, robots, fixings 10/10,
  frames wheels, tutorial gap), and fea's README example lands within 0.02% of F L^3/3EI.
- The tutorial is short (906 words), tested, and works with the published packages from an empty folder.
- Honest depth: guides end with "Where this stops"/"What this does not do", formulas, glossary and sources; frames has
  "What it rests on"; AGENTS.md tells agents to report estimates as estimates and never edit a check to pass.
- CHANGELOGs written for someone upgrading, each with "Printed sizes that moved".
- The docs site's live demos run the packages' own code in the page (topopt in a worker, fit, model-link, rules).
- Plain vocabulary throughout (FK grade 8 to 12 despite long sentences); create-rulecad's workspace README is a model
  of a short start page.
- Items the 6 November review marked fixed still hold: create-rulecad installs the current cad (0.7.97),
  `cad --version` works, `cad chekc` says did you mean "check" and exits 1.

## Findings (most severe first in the JSON; numbered in order found here)

### F1 (high, reproduced) The site's front door, jonibach.github.io/rulecad/, is a blank drop zone with no name, no explanation and no link to the docs
- Where: README.md:20-22 sends newcomers to it ("Try it now, with nothing to install"); docs/build.mjs puts the model page at the site root and the docs under /docs/.
- Evidence: `curl https://jonibach.github.io/rulecad/` returns 200, `<title>Model`; `grep -o 'href=' ` finds zero links; "rulecad" appears once (in an HTML comment). Headless Chrome screenshot at 1280x800: black page, dashed border, "Drop an STL file here, or choose one, to see it, check it for printing and make a link to share." Nothing else. A visitor without an STL (most) has nothing to do and no way to discover /docs/.
- Impact: the URL people will share and the repository's natural homepage is a dead end for all three audiences.
- Fix: make the root a landing page (what it is, one picture, three buttons: try the model page with a sample, read the docs, start a project), or at least add a sample model button and a header link to /docs/ and GitHub on the empty state. Set the repo's homepage field to it (it is empty: `gh repo view --json homepageUrl` gives "").

### F2 (high, reproduced) Four of the 21 packages have no page on the docs site, although the README promises "a page for each library"
- Where: README.md:7; docs/build.mjs `order`/`intro` (lines ~145-165) have no fea, gears, motors or smooth.
- Evidence: `curl -o /dev/null -w '%{http_code}'` on /docs/fea/, /docs/gears/, /docs/motors/, /docs/smooth/ gives 404 each; /docs/cad/ and /docs/frames/ give 200. The index nav lists 18 entries (17 packages + model page); fea is copied into the site only as frames' dependency (build.mjs:38).
- Impact: fea (the solver everything else trusts) and gears/motors (headline maker features) are invisible to anyone browsing the docs.
- Fix: add the four to `order` and `intro`; make the build fail when a packages/* folder has no page (a one-line check against the directory listing).

### F3 (medium, read) The top-level README describes fea, topopt and frames as they were weeks ago
- Where: README.md:51 (frames: `Joins, fittings and guides follow ([plan](…/issues/240))`), README.md:52 (fea: "How far a flat part bends"), README.md:54 (topopt: "for flat parts … as outlines ready to extrude").
- Evidence: issue 240 is CLOSED; packages/frames has join.mjs, fitting.mjs, guide.mjs, door.mjs, panel.mjs, jig.mjs, square.mjs and its README:25-48 documents joinModel, bracketModel, railModel, squareness. fea/README.md:3-4 and package.json describe 2D and 3D grids and a beam frame solver (fea/frame.mjs:473 `frame`, :707 `buckling`, :713 `modes`). topopt/README.md:3 "flat parts (2D) and solid ones (3D)". The docs site intro (build.mjs) is already current, so the two front pages disagree.
- Impact: the GitHub front page undersells the two most capable engineering packages and tells readers a closed plan is pending.
- Fix: generate the README table from each package.json description (shortened), or add a test that README table rows match a short `summary` field per package.

### F4 (high, reproduced) The big references cannot be navigated: no contents, one 124 KB section, and the docs site gives headings no anchors
- Where: packages/cad/README.md (1,837 lines, 185,086 bytes, longest line 1,997 chars, 13 `##` headings, no contents list); its `## Assemblies` runs from line 356 to 1485 (123,894 bytes) with 8 `###` (`### Beams` alone is lines 643-1057). fixings/README.md 1,082 lines, frames 1,645, flexures 1,203: none has a contents list (`grep -ci contents` = 0). EXAMPLES.md is 7,282 lines / 490,068 bytes (it does have a contents list). docs/md.mjs output on the site: `curl …/docs/cad/` is a 222,333-byte page with 28 headings and `grep -c 'id="'` = 0, so no heading can be linked to and there is no on-page contents.
- Impact: a maker or JS developer looking for "how do I add a guide rail" must scroll or Ctrl-F through 185 KB; no one can send a link to a section on the site; GitHub's outline button is the only aid and only on GitHub.
- Fix: give md.mjs heading ids and a generated "On this page" list; split cad/README.md into a short command reference plus topic pages (assemblies, frames, optimisation, boards), each under ~300 lines; cap paragraph length (lines of 1,000+ chars are single paragraphs carrying many rules).

### F5 (medium, read) AGENTS.md, the file every new project gives an AI agent, is a 30 KB wall whose frames section is a few giant paragraphs
- Where: packages/cad/AGENTS.md (296 lines, 30,132 bytes); the "Fits" section's frame bullets (beam, join, generator, guide, belt, order, kit) are single bullets of 20-40 wrapped lines.
- Evidence: `wc -c`; read in full. It is good content (rules first, look at the preview, report numbers, never edit a check to pass, ask before anything leaves the computer) but frame-specific instructions occupy roughly half of it and are given to every project, a soap-tray workspace included (create-rulecad copies it in: `ls my-designs` shows AGENTS.md and CLAUDE.md).
- Impact: agents load it in full on every turn; the general rules that matter for every design are diluted by frame detail most projects never use, and it will grow with every library.
- Fix: keep AGENTS.md to the general loop (about 80 lines) and have it point to per-topic agent notes (frames, machines, boards, optimisation) that `cad agents --topic frames` adds when a project first uses one.

### F6 (low, reproduced) The tutorial's sample output is out of date, though it says "every file and command here is run by the tests as written"
- Where: packages/cad/TUTORIAL.md:4 and :24-32.
- Evidence: followed the tutorial with the published packages (`npm create rulecad@latest my-designs` in /tmp, 6.4 s; then every command in sections 1-7). All commands worked, files copied verbatim from the tutorial built and the fit check printed exactly "closest gap 0.295 mm" as written. But `npx cad check home/soap-tray` prints 11 check lines (adds one piece, nothing in mid-air, first layer, layer-to-layer, islands, plus an orientation line) against the 6 shown, and create-rulecad now also makes "a box with a screwed lid", which the tutorial doesn't mention.
- Fix: have the doc test compare shown output blocks too, or mark them as abridged.
- Also: hook.js (TUTORIAL.md:114) writes `v.plate / 2 / 2` where the natural `v.plate / 4` is refused by the no-numbers rule. Teaching the first-time user to dodge the rule by chaining 2s undercuts the rule's purpose; a `screw_at` variable with a rule would teach the intended habit.

### F7 (high, reproduced) Almost nothing the kit predicts has been printed and measured, and no front page says so
- Where: packages/rules/*.json; examples/bench/results.json; open issues; README.md (no statement of it).
- Evidence: a script over all 305 rule files counted rule values by `kind`: spec 2,952, community 645, estimate 356, default 130, derived 122, **measured 1** (x1c.json:193, a self-tapping M3 hole in PLA, "fit bar … MEASURE.md row 5", 2026-11-10). examples/bench/results.json has predictions filled in and the `material` block empty (`"filament":"","printed":"","tested":""`), i.e. no bench test has been run. Of the 18 open issues, 12 are "print and measure" items waiting on a person (#32, #36, #38, #129, #130, #163, #190, #197, #202, #223, #251, #264, #276), listed in docs/issues-2026-11-22.md "Waiting on a person". Every frame stiffness, join play, gear backlash default, belt tension and the topopt/fea modulus rests on spec sheets or estimates. Zero photographs of any printed result are tracked (`git ls-files` finds 39 image files, all SVG drawings; no jpg/png/mp4).
- Impact: a maker reading "checked", "margin", "verified" will assume the numbers have been tested on real prints; the first failures they meet will be the first data. This is the single biggest credibility risk at launch.
- Fix: before advertising, print and measure at least the fixings coupon (#223), the slot coupon (#251) and the lever bench (#32), publish the photos and the measured-against-predicted table, and add a short "How far to trust the numbers" section on the front page with the counts above (generated, so it stays true).

### F8 (high, read) No pictures or films of results anywhere a newcomer looks
- Where: README.md (0 images), packages/cad/README.md (0), TUTORIAL.md (0), EXAMPLES.md (0 in 7,282 lines), docs/guides/*.md (0). Across all 21 package READMEs there are 8 images: rules 4 drawings, gears 1, frames 1, topopt 1 (all SVG diagrams).
- Evidence: `grep -c '!\['` on each file. The docs site does show a generated soap-tray preview PNG on the cad page and live demos (a real strength), but the GitHub front page and npm pages, where most people land, show only text.
- Impact: a maker decides in seconds from a picture; with none, "a kit for designing physical things" stays abstract. A frame, a printed arm, a flexure catch or a gear pair photographed would sell the kit better than any paragraph.
- Fix: a hero image (render plus photo) at the top of README.md; a gallery page on the site built from the examples (the build already renders previews); a 20-second screen capture of `cad check` → preview → link in the viewer.

### F9 (medium, read) No comparison with the tools people already use, and no plain statement of who it is for and what it is not
- Where: README.md, docs site index, cad/README.md.
- Evidence: `grep -i 'openscad|cadquery|build123d|fusion|onshape|freecad'` over README.md, every package README and docs/ finds nothing. The only "Limits" heading in any README is fixings/README.md:925. The README's opening ("A kit for designing physical things you can trace, check, share and print") does not say: code-first (you write JavaScript), FDM-first, Bambu-first (the printer sets that ship), single-maintainer, pre-1.0, predictions unmeasured.
- Impact: a JS developer comparing with CadQuery/build123d, or a maker comparing with OpenSCAD or Fusion, cannot tell in two minutes why to choose rulecad; people arrive with the wrong expectations.
- Fix: a "Why rulecad / when not to use it" section: rules-with-sources, checks as data, links with nothing uploaded, agent-first workflow, against OpenSCAD (no traceability, no checks), CadQuery/build123d (B-rep, STEP, Python), JSCAD itself (rulecad sits on it), hosted CAD; and a "Known limits" list.

### F10 (medium, reproduced) GitHub community profile is 57% and the repository lacks the files a public launch expects
- Evidence: `gh api repos/JoniBach/rulecad/community/profile` → health_percentage 57; code_of_conduct null, issue_template null (only `.github/ISSUE_TEMPLATE/correct-a-rule.yml` plus `config.yml` with `blank_issues_enabled: true`; no bug report form), pull_request_template null; no SECURITY.md (`ls -a` at the root and .github). `gh repo view` → hasDiscussionsEnabled false, homepageUrl "" (the Pages site is not linked from the repo header), 0 stars, 0 forks. CONTRIBUTING.md has a two-line "Conduct" section, which is kind but not a code of conduct GitHub recognises. The kit runs user designs in a child process and parses links from strangers, so a security contact matters.
- Fix: add SECURITY.md (how to report, what the sandbox does and does not promise), CODE_OF_CONDUCT.md (Contributor Covenant), a bug-report and a "my print didn't match" issue form, a PR template that asks for the change note and test, enable Discussions (show-and-tell for prints), set the homepage URL.

### F11 (medium, reproduced) GitHub release notes are commit titles, not notes; four packages have no changelog
- Evidence: `gh release list` shows 288 releases (one per package version, created by the publish workflow); `gh release view '@rulecad/cad@0.7.97'` body is a list of merged PR titles such as "Robust stress limits and mechanisms: worst of thin, as made and thick (#39, #82) (#330)". Meanwhile packages/cad/CHANGELOG.md for 0.7.97 is excellent (what changed, for someone upgrading, and a "Printed sizes that moved" list). fit, keyboard-layout, model-link and versions have no CHANGELOG.md. There is no kit-level release note: a user cannot see "what's new in rulecad this month" in one place; with 21 packages and ~5 releases a day the Releases page is noise.
- Fix: put the CHANGELOG section into the GitHub release body; publish a kit-level digest (weekly or per milestone) on the site; add the four missing changelogs.

### F12 (high, reproduced) A maker without a Bambu X1C has no documented path: one printer ships, and every example names it
- Where: packages/rules (printer sets); TUTORIAL.md; EXAMPLES.md; cad/README.md:136-140.
- Evidence: `grep -l 'bed' packages/rules/*.json` → only x1c.json is a printer. In a fresh workspace, `npx cad new other --printer mk4` → "there is no printer rule set "mk4" (rules/mk4.json, or the kit's, as x1c)"; `npx cad rules draft printer mk4` → usage error (draft exists for pdf, profile, slot, slot_nut, not printers). Designs reach the printer by its set's name inside expressions (`"value": "x1c.line * 4"`, `"uses": ["x1c"]`): TUTORIAL.md 8 times, EXAMPLES.md 82 times. Nothing tells a Prusa, Ender or Voron owner what to copy, which fields matter, or how a design follows a project's printer rather than X1C by name.
- Impact: most makers do not own an X1C; the first question ("does it work with my printer?") has no answer in the docs, and the documented style ties every design to one printer's name.
- Fix: ship four or five common printer sets (Prusa MK4/Core One, Ender 3 V3, Bambu A1/P1S, Voron 2.4) as `default`-kind values; add `cad rules draft printer`; document a printer-neutral name (e.g. `printer.line`) that resolves to the project's printer, and use it in the tutorial.

### F13 (medium, reproduced) About one export in five is not described in its README, and there is no generated interface reference
- Evidence: scratch/docs-readiness/exp.mjs imported every published entry point of 17 libraries and searched each README for each export name: 726 exports, 141 never named. Worst: flexures 35 of 160 (bistableModel, cartwheelModel, compoundGuideModel, contactLeafModel …), fixings 23 of 83, pcb 20 of 51, model-link 18 of 33 (fromSTL, check, expand …), topopt 10 of 30, variables 6 of 10 (checkRuleSet, unitsOf …). frames, gears, printcheck, versions, keyboard-layout: 0 missing (well done). Types are generated at publish (scripts/types.mjs) but not rendered anywhere; the docs site shows each README as "the reference".
- Impact: a JS developer cannot discover a function except by reading source; a front-end or IDE would need a machine-readable list of what exists.
- Fix: render the JSDoc/d.ts into an API page per package on the site (TypeDoc or a small script over the existing JSDoc), and add a test that every export appears either in the README or in that reference with a description.

### F14 (low, reproduced) Several README snippets are fragments that throw if copied as they are
- Evidence: scratch/docs-readiness/runjs.mjs ran every ```js block that starts with an import: shapes 0 of 4 run (README.md:13 `body is not defined`, :38 `extrudeLinear is not defined`, :65 and :121 `v is not defined`); flexures 3 of 14 fail (README.md:522 `pla is not defined`, :1063 and :1139 `petg is not defined`); frames 16 of 17 run (the one throw at :941 is the documented refusal). The shapes example is the first thing a JSCAD developer copies.
- Fix: make each import-led block self-contained (define `body`, load `pla` from @rulecad/rules) and run them in the doc tests as fixings' and gears' already are.

### F15 (low, read) Small slips between prose and the output it explains
- motors/README.md:38 says the D-bore is "4.8 mm over its flat"; the snippet's own printed output (and my run) gives 4.7.
- cad/README.md:142, :208, :288 mention a "smart mirror" and a `mirror` alias: the owner's personal display leaking into the public reference.
- npm `homepage` for every package points at the GitHub folder, not the docs site page that has the live demo.
- frames/package.json description is 1,724 characters (npm search shows it whole); the others are 88-433.

### F16 (medium, read) "No dependencies" and "Dependency-free JS" overstate the kit as a whole
- Where: README.md:4 ("plain JavaScript modules with **no dependencies** (shapes uses the JSCAD you already have)"); GitHub description "Dependency-free JS, MIT."; topic `zero-dependency`.
- Evidence: package.json files: pcb depends on 17 third-party packages (tscircuit, resvg, flatten-js, circuit-json-to-gerber …); cad on @jscad/modeling and three; flexures and shapes take manifold-3d as well as JSCAD as peers; fixings, frames, gears, motors need JSCAD. True for printcheck, fit, variables, versions, keyboard-layout, model-link, robots, fea, topopt, smooth.
- Impact: a JS developer who picks the kit for "zero-dependency" and installs pcb or cad gets a large tree; the claim invites a credibility hit on day one.
- Fix: say it per package (a column "depends on" in the README table: none / JSCAD (peer) / JSCAD + Manifold / third-party), and drop "Dependency-free" from the repo description.

### F17 (medium, reproduced) There is no catalogue of finding codes, the interface an agent or a front-end acts on
- Evidence: AGENTS.md:47 tells agents "`--json` … each finding has a code"; `cad check --json` does give `{level,text,code,refs}` (reproduced on the soap tray). A grep of `code: '…'` literals in cad/lib, cad/bin, frames, fixings and flexures finds 143 distinct codes; 63 of them appear in no README or AGENTS.md. cad/README.md "## Checks" (line 1826) is 11 lines and still says the bed is "(256 mm)", a fixed figure, where it is now the printer set's.
- Impact: an IDE cannot map a code to help text or a fix; an agent sees codes like `join.drop` only when they fire, with no page to look them up.
- Fix: generate a codes reference (code, level(s), meaning, what to change, the doc section) from the sources into the site, and fail a test when a new code has no entry.

### F18 (low, read) docs/ mixes the public site's sources with internal working papers
- Where: docs/review-2026-11.md, docs/issues-2026-11-22.md, docs/robots-gap-analysis.md (written against cad 0.7.41), docs/fixings-and-frames.md (a specification "for two additions"), beside docs/guides/ and the site builder.
- Impact: GitHub's community profile lists /docs as the documentation (`documentation: …/tree/master/docs`, note: master, the branch is main); a visitor who opens it finds plans and a review, not user documentation.
- Fix: move working papers to docs/internal/ (or the wiki), and add a docs/README line pointing users to the site.

## Before advertising to users: what must be true

1. The site root introduces rulecad (name, one picture, what it is for, buttons to try a sample model, read the docs,
   start a project) and the repo's homepage field points at it (F1).
2. Every package has a docs page; the build fails if one doesn't (F2). The README table matches what packages do
   now (F3) and says per package what it depends on (F16).
3. Real results, shown: at least the fixings coupon, slot coupon and lever bench printed, photographed and measured,
   with a predicted-against-measured table; a hero image and a short film; a gallery (F7, F8).
4. A "How far to trust the numbers" note on the front page, generated from the rule kinds (today: 1 measured of
   4,206), and a "Known limits / when not to use it" list (F7, F9).
5. Printers beyond the X1C, and a printer-neutral way to write designs (F12).
6. A short "Why rulecad" with an honest comparison to OpenSCAD, CadQuery/build123d, JSCAD and hosted CAD (F9).
7. Community files: SECURITY.md (the sandbox's promises), CODE_OF_CONDUCT.md, bug and "print didn't match" issue
   forms, a PR template, Discussions on (F10).
8. Contents lists and heading anchors on long pages; the cad reference split into topic pages (F4).
9. Human release notes in GitHub releases and a kit-level "what's new" (F11).

## Before a front-end or IDE is built on the documents and interfaces

1. A generated interface reference from the JSDoc/d.ts for every package, covering all exports (F13); one material
   key convention and one torque unit across packages (reported by journey-libraries).
2. A finding-code catalogue as data (code, levels, meaning, fix, doc anchor), tested for completeness (F17).
3. Stable anchors for every doc section, so the IDE can deep-link help from a finding or a field (F4).
4. Schemas as the single source of field documentation: every field in object/project/assembly/problem schemas with
   a `description`, so the editor's hover text and the README cannot drift (today the README restates them by hand).
5. `--json` on every command with one result shape (reported by cad-cli), documented as an interface with a version.
6. Agent notes split per topic (F5), so the IDE and agents load only what a project uses.
7. Printer-neutral designs (F12), or an IDE's "choose your printer" has nothing to switch.

## References checked against

- Euler-Bernoulli cantilever tip deflection F L^3 / 3 E I (fea README example: 2.9857 mm against 2.9851 mm).
- Spur gear contact ratio (sqrt(ra1^2-rb1^2)+sqrt(ra2^2-rb2^2)-a sin(alpha)) / (pi m cos(alpha)) for 18/42 teeth,
  module 1, 20 degrees, centre 30: 1.627, matching the README's 1.63.

## Coverage

- Read fully: README.md, CONTRIBUTING.md, packages/cad/TUTORIAL.md, packages/cad/AGENTS.md, READMEs of printcheck,
  fit, model-link, variables, versions, keyboard-layout, viewer, smooth, create-rulecad; docs/README.md;
  docs/issues-2026-11-22.md; the generated workspace README.
- Read in part and exercised: gears (first half), motors (first 50 lines), fea (first 60), topopt (first 45), robots
  (first 75), shapes (first 45), frames (outline, opening, wheels section), flexures (snippets), fixings (all
  example/output pairs run), cad/README.md (outline, opening, Checks, workspace), EXAMPLES.md (outline, chapter 1 and
  16 openings), docs/guides (outlines and openings), docs/build.mjs (page list), the CHANGELOG of cad.
- Run: the tutorial end to end with published packages; the frame starter; 25 example/output pairs; every
  import-led JS block in frames, flexures, shapes; exports-vs-README across 17 packages; rule-kind census; live site
  status codes and screenshots; gh community profile, releases, issues; npm metadata.
- Not covered: pcb and rules READMEs beyond their snippet counts; the bodies of the cad README's Assemblies and
  Optimised parts sections and of EXAMPLES chapters 2-15 and 17; whether every guide command still runs; the live
  demos' behaviour beyond the index (test/docs.browser.mjs exists for that); accessibility of the site; mobile layout.

REPORT COMPLETE
