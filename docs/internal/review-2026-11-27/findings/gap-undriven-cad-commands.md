# gap-undriven-cad-commands: the measure-and-feed-back loop and the other undriven cad commands

Progress: all scope commands driven; report complete (see end).

## Findings

Setup used throughout: a scratch workspace copied from packages/create-rulecad/template (git init, committed), at
scratch/gap-undriven-cad-commands/ws; CAD = node packages/cad/bin/cad.mjs.

### G1. HIGH (reproduced). A release is always rebuilt and compared with today's rule sets: `loadRuleSet(name, dir)` ignores `dir`, so a measured rule never flags a release and `cad export x@0.1.0` draws today's part
Where: packages/cad/lib/rules.mjs:13-22 (`return readJson(own)` whatever `dir` is), callers lib/versions.mjs:104 (snapshot) and lib/design.mjs:208 (build of a release).

`materialise()` writes the tagged rules/x1c.json into .versions/home/box@0.1.0/rules/ and passes that folder as
`rulesDir`; `loadRuleSet(u, d.rulesDir)` finds the file there, then returns the workspace's rules/x1c.json instead.
Repro (template workspace, rules committed, `cad release home/box -m first` and `home/lid`): set rules/x1c.json
`line` 0.42 -> 0.45 (the same edit `cad measured home/lidded-box x1c.line=0.45` makes), then

    CAD values home/box@0.1.0 | grep wall    wall 1.8 mm = x1c.line * 4     (the release was 1.68; after git checkout of x1c.json it says 1.68 again)
    CAD diff home/box 0.1.0                  home/box 0.1.0 -> now: no changes
    CAD status home                          box 0.1.0 up to date
    CAD release home/box -m x --dry-run      nothing has changed since 0.1.0

A script calling `snapshot(materialise(d,'0.1.0'))` and `snapshot(d)` prints `release wall 1.8 now wall 1.8` while
.versions/home/box@0.1.0/rules/x1c.json holds line 0.42. compare() in @rulecad/versions is right (it has a "rule x → y"
patch reason, versions.mjs:83); it is never given the old figures. The line has been this way since the first commit
(git log -L, 32afd63, b1f2fce, 285eb31). This is distinct from cad-cli F3 (sets read outside "uses"): here x1c *is* in
"uses" and the variable reads it by name.
Impact: the last step of the measure loop is dead: no rule change, measured or not, ever makes a part "need a patch
release"; and a released part rebuilt later silently takes today's printer and plastic figures.
Fix: `return readJson(file)` when `dir` is given (copy only when it is not); a test that releases, edits a used rule and
expects `cad status` to say "needs a patch release" and `cad values x@0.1.0` to give the old value. Effort: S.

### G2. HIGH (reproduced). `cad measured` says "nothing the checks say has moved" when a fasten's hole has moved
Where: packages/cad/lib/measured.mjs:31 (keyOf = code + JSON of refs) and 231-236.

    CAD measured home/lidded-box x1c.hole_comp=0.15 --source "test print"
      2026-11-27  lidded-box  x1c.hole_comp: measured 0.15 mm, predicted 0.1 (community), ratio 1.5  [test print]
      nothing the checks say has moved                                        (exit 0; --json: "moved": [])
    CAD check home/lidded-box   ... lid's hole measures 3.55 mm ... (x1c.hole_comp 0.15 mm)    (it was 3.5 mm)

A findings match is by code plus refs; a fasten's refs carry `screws: ["hole at -24.96, -14.96, 1.5", ...]` whose
order changes with the hole size (before: first is "-24.96, 14.96", after "-24.96, -14.96"), so all seven fasten
findings are "new" and none is compared (instrumented: NOKEY fasten.holes, .clearance, .end, .length, .engagement,
.seat, .access). The command's one job after writing is to say what moved, and for the common measurement (a hole's
compensation, a fit) it reports nothing.
Impact: a maker who measures their printer is told it changed nothing, and stops measuring; an agent reads moved: [].
Fix: match findings by code plus a stable identity (the fasten's index, the fit's a/b), not every ref; compare
`values` as well as text; add a test that measures hole_comp on the template and expects fasten.clearance in moved. Effort: S.

### G3. MEDIUM (reproduced). `cad measured`'s "moved" also reports findings that did not move: duplicate keys cross-match
Where: packages/cad/lib/measured.mjs:231 (`new Map(before.map((x) => [keyOf(x), x]))`).
Several findings share one code and refs (a fasten gives two fasten.clearance lines, "passes between the lips" and
"hole measures 5.6 mm"); the Map keeps only the last, so each is compared with its sibling. Bench copy:
`CAD measured benchmarks/joint-test c1.drop=0.40 --json` gives 10 "moved" rows; one is the real prediction
(join.drop 0.344 -> 0.4) and 2 are real knock-ons (frame.frequency 840.2 -> 840 Hz, frame.stress); 7 are siblings, e.g.
`fasten.clearance | was "The dial arm, 2 M5 button screws: an M5 screw passes between the lips..." => "...gauge's hole
measures 5.6 mm"`, and fitting.tongue "the upright's tongue" => "the base leg's tongue". With G2 the list is empty when
something moved and noisy when little did. Fix: as G2 (a stable identity per finding, compare like with like). Effort: S.

### G4. MEDIUM (reproduced). `cad measured` writes impossible figures as `kind: measured` with today's date, and the ledger keeps them after the rule is reverted
Where: packages/cad/bin/cad.mjs:1352 (`Number(x.slice(i + 1))`), lib/measured.mjs:177-200 (range checks exist only for the holds coupon's fits, the flank, the bolt, drops and sags).
In the template workspace each of these was accepted, written into rules/x1c.json as measured, and logged:

    CAD measured home/lidded-box x1c.fit=          measured 0 mm, predicted 0.2 (community), ratio 0     (Number("") is 0)
    CAD measured home/lidded-box x1c.fit=-1        measured -1 mm ... ratio -5
    CAD measured home/lidded-box x1c.fit=1e3       measured 1000 mm ... ratio 5000
    CAD measured home/lidded-box x1c.hole_comp=5   measured 5 mm ... ratio 50

(`x1c.fit=abc` and `x1c.fit=0.2mm` are refused: "a measurement is a number (got NaN)", and `--unit in` is refused
against mm: good.) After `git checkout rules/x1c.json`, projects/home/ledger.jsonl still holds the four rows; there is
no command to strike one, and `cad history` and the model page's "predicted against measured" show them.
Impact: one slip of the keyboard becomes the most trusted kind of figure, silently changing every hole and fit.
Fix: refuse an empty value; for a rule that already exists, refuse a sign change and warn past a ratio (say 0.5 to 2)
unless --force; let `cad measured --undo <name>` (or a ledger row's "struck") take a row back. Effort: S.

### G5. MEDIUM (reproduced). `cad measured --table` lists only `estimate` rules, so on the template it says the kit assumes nothing while two of its figures say "tune with a test print"
Where: packages/cad/lib/measured.mjs:242-251 (reads only the `rules.estimate` finding).
Template workspace: `CAD measured home/lidded-box --table` prints the header and no rows (exit 0). The lid's holes and
fit rest on x1c.hole_comp and x1c.fit, both `community` with source "Common FDM practice; tune with a test print", and
those are exactly what a maker's first test print settles. On the bench's slot coupon the table lists print_gap, press,
slip and print_flow (none of which the slot coupon measures) and not x1c.fit, which it does replace. `--table --json`
ignores --json (prints Markdown).
Fix: list community and default figures too (as "rule of thumb"), mark the rows this assembly's coupon measures, and
give --json. Effort: S.

### G6. HIGH (reproduced). The measure loop writes into whichever workspace runs it, and its coupons live only in the repository's examples, so a maker's measurements never reach their own designs
Where: docs/guides/pilot-insert-nut.md:66-71, examples/bench/projects/benchmarks/MEASURE.md (rows 22-47), packages/cad/lib/measured.mjs:51,66,87,101,138 (sources naming "examples/bench/projects/benchmarks/MEASURE.md").
The guide says: print `examples/bench/projects/benchmarks/objects/fixings-coupon`, then
`cad measured benchmarks/fixings-test <rule>=<figure>`, "Every design drawn with v.fixings then follows it". But
`cad measured` writes to the rules/ of the workspace it runs in (measured.mjs:41, `path.join(WS, 'rules', ...)`). A
maker's designs live in the workspace `npm create rulecad` made, which has no benchmarks project (the template has
home/ only; create-rulecad ships no coupon), and no command brings one in or carries a measured figure across. Run in a
copy of the bench (the documented route), the figure lands in bench/rules/x1c.json; that is how examples.md E-h found
slot_gap and pin_gap stranded in examples/bench/rules/x1c.json, and how rules-data F3 counts 1 measured rule in 4,206.
I checked the workaround: copying examples/bench/projects/benchmarks into a template workspace works
(`cad check benchmarks/slot-test` passes there, its x1c copied from the kit), but nothing says to do it, and the
written source then points at "examples/bench/projects/benchmarks/MEASURE.md", a path that does not exist in that
workspace.
Impact: the kit's main promise (trace a rule, then confirm it by measurement) is not reachable for the maker without
a git clone and hand-copying; it is the reason the measured tier is empty.
Fix: ship the coupons as a template project (`npm create rulecad --coupons`, or `cad new benchmarks --coupons`) with
MEASURE.md beside them; let `cad measured` take a printer set directly (`cad measured x1c.pilot_m3=2.9` with no
assembly, writing the workspace's copy); add `cad rules export <set> --measured` to produce a PR-ready diff for the kit. Effort: M.

### G7. MEDIUM (reproduced). `cad rules draft --from <sheet.pdf>` misses every MPa, GPa and °C figure and turns mm/s and g/cm³ into mm and g
Where: packages/cad/lib/sheet.mjs:479 (UNITS: mm, N m, Ncm, kg cm, V, A, mH, ohm, rpm, Hz, g, kg, °; the look-ahead `(?![a-zA-Z])` lets "/" through).
Run on Bambu Lab's PLA Basic TDS (the PDF the rules-data verifier downloaded): `CAD rules draft plasheet --from pla.pdf`
writes 13 figures in 0.9 s: figure_001 300 mm (from "300 mm/s"), figure_010 1.24 g (from "1.24 g/cm³"), figure_011
2.16 kg (a melt-flow condition), 55 ° and 54 ° (heat-deflection temperatures, as angles). pdfText found the lines
"2680 ± 130 MPa", "2160 ± 90 MPa", "Tensile Strength" (368 lines in all), but no MPa figure is drafted, so the
modulus and strength the kit's plastics need are exactly what it leaves out. The figures are labelled DRAFT and
estimate, so nothing wrong is trusted, but the tool is tuned for motor and part sheets and says nothing of that.
Fix: add MPa, GPa, kPa, °C, g/cm³, mm/s, %, and refuse a unit followed by "/"; say in the help it reads text PDFs of part
sheets. Effort: S.

### G8. MEDIUM (reproduced). `cad measure --rules` writes 63 placeholder rules as `kind: derived` with no source URL or licence, and `cad rules check` passes them with nothing to know
Where: packages/cad/lib/meshcmd.mjs (draft rules), versus `cad rules draft` (sheet.mjs:519, estimate plus a rules.draft warning).
`CAD measure exports/home/box@0.1.0.3mf --no-pictures --rules boxm` -> "draft rules: rules/boxm.json (63 values, kind
derived: rename them for what they are)"; the set has no source or licence (`--source`/`--licence` are optional; AGENTS.md
tells agents to give them), each rule's source is the file name, names are stretch1_len, stretch2_from, ...; then
`CAD rules check boxm` -> "1 of 1 rule sets pass" with no warning. The two draft routes disagree: one marks drafts as
estimates and warns until each is filled, the other stamps them derived (a trusted kind) and is silent.
Fix: write measured drafts as estimate with the same rules.draft warning until renamed, or flag placeholder names
(`stretchN_*`, `figure_NNN`) in rules check; require --source for --rules. Effort: S.

### G9. MEDIUM (reproduced). An untouched draft profile passes `cad rules check` with exit 0
`CAD rules draft profile mine` then `CAD rules check mine` -> "mine: passes, 1 to know / WARN 39 of its 39 figures are
still the draft's ... (rules.draft) / 1 of 1 rule sets pass", exit 0. AGENTS.md says to run the check "until it has no
rules.draft warning", so an agent knows; a script or CI using the exit code does not. `cad rules draw mine` draws it
without remark. Fix: fail when every figure (or any required one: width, height, slot) is still the draft's; keep warn
for a partly filled set. Effort: S.

### G10. MEDIUM (reproduced). --json is accepted and ignored by most commands in this unit
Accepted (no "no option" refusal) and answered in text: `cad measured --table --json` (Markdown table),
`cad compare ... --json` (a path), `cad import-kle ... --json` ("made projects/home/layouts/x.json: 3 rows, 7 keys"),
`cad measure ... --json` (the text report), `cad rules draw mine --json` ("drew mine.svg"), `cad animate leg/stand --json`
(two absolute paths). Honoured: measured (recording), kit, plates, order, rules check, and every error (the main()
catch prints {error:{code,message}}). Extends cad-cli's list (status, diff, release, printed, link). An agent driving
the loop gets data for the write and prose for the table that tells it what to measure. Fix: a per-command table of
options (cad-cli F18) so an unsupported --json is refused, then add JSON to the table, measure and match. Effort: M.

### G11. LOW (reproduced). `cad compare --set` changes both sides, and the picture's name ignores it
bin/cad.mjs:1134-1140. `CAD compare home/box wide 0.1.0 --set width=70` overwrote .preview/home/box-wide-vs-0.1.0.png
with both boxes 70 wide (the variant "wide" is 90, the release 60): the earlier picture of the real comparison is gone
and the new one shows no difference. Output is an absolute path where other commands print relative ones.
Fix: refuse --set with compare (or apply it to the first side only and put it in the file name). Effort: S.

### G12. LOW (reproduced). `cad match --tol abc` runs with NaN and fails a perfect match
`CAD match home/box exports/home/box@0.1.0.3mf --tol abc` -> "tolerance NaN mm", both lines ✗, exit 1, for a model
that is the design's own export (0 mm everywhere). `--tol -1` the same. Fix: refuse a tolerance that is not above 0. Effort: S.

### G13. LOW (reproduced). `cad import-kle` into a project that does not exist makes a stray folder; an empty layout is accepted
`CAD import-kle kle.json nope/tiny` -> "made projects/nope/layouts/tiny.json" with no project.json (cad status ignores
it; nothing says the project is missing). `[]` imports as "0 rows, 0 keys". Good: rotated and tall keys are named in
notes ("rotated keys are placed as if straight", "Enter is tall or stepped: placed as 1u wide"), an existing file needs
--force, and broken JSON gets "this isn't keyboard-layout-editor data". Fix: refuse an unknown project (name the
projects) and an empty layout. Effort: S.

### G14. LOW (reproduced). An unknown rule set's refusal lists all 330 sets (about 6 KB) with no nearest name
`CAD rules draw 2020-misumi-hfs5` -> "no rule set "2020-misumi-hfs5" (there are: x1c, 28byj48, ... 330 names)". The
set is profile-2020-misumi-hfs5; `near()` (used for commands and options, cad.mjs:482-484) is not used here. In an
agent's context this is noise; for a maker the answer is buried. `cad rules draw` also writes <set>.svg into the
current folder rather than .preview/. Fix: "did you mean profile-2020-misumi-hfs5?" and at most ten names. Effort: S.

### G15. LOW (reproduced). kit, plates and order on an object say it does not exist
`CAD kit home/box` -> 'cad kit works on an assembly (<project>/<assembly>), and there is no "home/box"', though
home/box is an object. Same for plates and order (bin/cad.mjs:1187, 1244). Fix: "home/box is an object; these take an
assembly (home/lidded-box)". Effort: S.

### G16. LOW (reproduced). `cad animate` of a lamina mechanism runs two minutes in silence
`CAD animate mechanisms/latch` (bench copy): 2 min 1 s with no output until three absolute paths; `leg/stand` 35 s.
--progress is not wired to it. Exit 0 whatever the mechanism's own findings say. Fix: progress on stderr; print the
mechanism's fails. Effort: S.

## Assessment

The commands outside the measure loop are in good shape. `cad kit`, `cad plates` and `cad order` ran on the template's
lidded box in 2-3 s each, wrote a correct, readable build folder (README, buy.csv with packs, one PLA plate of 24.8 g,
the two steps with key and torque), refused a failing design by name with exit 1 (also under --json), and kept
unchanged plates. `cad measure` and `cad match` are fast (0.8 s and 5 s), plain and honest (a design matched to its own
export reads 0 mm everywhere and passes; matched to the wrong part, 10.64 mm and exit 1). import-kle names what it
approximates. Errors are plain sentences and exit 1 throughout.

The loop that is the kit's main promise does not work end to end. Writing works: `cad measured` checks every value
before writing any, copies the set into the workspace, stamps kind measured, source and date, keeps a ledger, and for
the joint rig works the spring out correctly (k = F L^2 / (drop - beam's own) = 19.613 x 151.5^2 / 0.356 = 1.2645e6
N mm/rad = 1.264 N m/mrad, as written). But (G1) a release is always rebuilt and compared against today's rule
sets, so no measured rule ever flags a dependent part as changed and `cad export x@0.1.0` draws today's part; (G2/G3)
the "what moved" report is empty when a hole moved and noisy when little did; (G4) any number, including an empty
one, is accepted as a measurement outside the few coupon-specific ranges; (G5) the table of what to measure ignores
community figures, so on the template it is empty; and (G6) the coupons live only in the repository's examples and the
command writes to whichever workspace runs it, so measurements land in the bench copy, never in the maker's designs.
That, more than lack of printing, is why the kit holds 1 measured rule in 4,206.

## Strengths

- Atomic, checked writes: measured.mjs:182-230 checks every value (units, ranges for the holds coupon, slot geometry
  via slotModel) before any file is written; a unit mismatch is refused ("x1c.fit is in mm, and this is in in").
- The joint-rig arithmetic is right and self-describing: the written source says the drop, force, arm, the beam's own
  bending and the spring (verified by hand above).
- `cad kit` refuses a failing design (kit.check with the failures named, exit 1) and its README is usable without the model.
- plates re-pack only what changed ("lidded-box-base-1 (unchanged)"), with the gap from the printer's rules (0.84 mm = 2 lines).
- measure and match are quick and their reports read well; --no-pictures avoids Chrome.
- import-kle and the draft commands say plainly what they approximate or leave for the person.

## References checked

- Rotational spring from a cantilever end drop: drop = F L^2 / k for a pinned-spring root (Roark, Formulas for Stress
  and Strain, cantilever with end load; rotational spring superposed), matching measured.mjs:209 and README line 802.
- Bambu Lab PLA Basic TDS (the PDF fetched by the rules-data verifier): 2680 and 2160 MPa moduli, used for G7.

## Coverage

Read fully: packages/cad/bin/cad.mjs lines 1-229, 436-669, 960-1414 (dispatch and every command in scope);
lib/measured.mjs; lib/plates.mjs; lib/rules.mjs 1-40; lib/versions.mjs 1-110; lib/design.mjs 47-98, 155-244;
@rulecad/versions compare(). Skimmed: lib/meshcmd.mjs (match criteria), lib/sheet.mjs (draftSet, pdfText, UNITS),
README passages on measured, kit, plates, order, measure, match, rules draft/draw; MEASURE.md rows 18-47;
docs/guides/pilot-insert-nut.md. Not covered: lib/kit.mjs, lib/order.mjs and lib/profilemeasure.mjs not read line
by line (driven only through the commands, profilemeasure not driven at all: no beam model or DXF to hand); the
fixings coupon (67 s and 1 GB a check) and beam coupon flows not run; `cad link --md` and short links not run (would
upload); `cad animate` of a drive; the model page's "predicted against measured" panel.
Experiments: about 60 command runs and 5 instrumentation scripts (scratch/gap-undriven-cad-commands/dbg*.mjs).

## Scores

- The measure loop works end to end: 1/5 (writing works; nothing downstream sees it, and the coupons are not reachable from a user's workspace).
- Correctness of the commands' results: 3/5 (kit/plates/order/measure/match right; versions and moved wrong).
- Input handling and refusals: 3/5 (plain errors and exit codes; measured, match --tol and import-kle accept nonsense).
- Machine-readable output for agents: 2/5 (--json ignored by six commands here).
- Documentation matches behaviour: 3/5 (README passages followed as written mostly worked; the guide's "every design then follows it" is not true outside the bench).

REPORT COMPLETE
