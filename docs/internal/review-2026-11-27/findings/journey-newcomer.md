# Journey review: a newcomer with a printer, from `npm create` to a checked, exported part

Unit key: journey-newcomer. 27 Nov 2026. Two sittings (the first reviewer was cut off after the tutorial; the second
spot-checked two of its findings, `cad check --help` refused and `home/hok` with no suggestion, both still hold, and
carried on). Status: finished.

Replayable workspace: `/tmp/rulecad-review/scratch/journey-newcomer/my-designs/` (made by `npm create rulecad@latest`
when npm had create-rulecad 0.3.27 / @rulecad/cad 0.7.92). Inside: the tutorial's hook, my own
`projects/home/objects/headphone-hook.*`, `headband.*` (reference), `rules/headphones.json`,
`assemblies/headphones-on-hook.json`, the mistakes in `projects/mist/objects/*` (outputs in
`/tmp/rulecad-review/scratch/journey-newcomer/m_*.txt`), EXAMPLES chapter 3 (hinged box) and chapter 5 (optimised arm).
Copy from before chapter 3: `my-designs.before-ex3/`. Validation scripts: `tools/mesh3mf.py`, `tools/stlcheck.py`,
`tools/decode.mjs`. A fresh workspace with the current npm versions (0.3.28 / 0.7.97): `fresh2/my-designs`.

## Assessment

For a maker who can edit a JSON file and copy a few lines of JavaScript, rulecad's first hour is unusually good.
`npm create rulecad@latest my-designs` finishes in 4 to 5 s with no prompts, no build and no vulnerabilities, and the
first `npx cad check` passes about 10 s after the first command. Every step of TUTORIAL.md worked exactly as written,
including the six documented error messages, word for word. My own headphone hook (two M4 holes, a rounded lip, a
measured rule set for the headband) passed its first check after about ten minutes of writing; the kit drew the M4
holes as teardrops because the part prints on its side, without being asked. The preview is clear, exports are closed
oriented meshes, the share link round-trips to the same volume, and checks run in 1.3 to 4 s.

What holds it back: (1) the documented path breaks itself in one place: EXAMPLES chapter 3, followed in the workspace
the docs say to start from, overwrites the template's `lid` and shadows its `box`, so the shipped lidded-box example
fails afterwards; (2) a few checks give false ticks or silently ignore input (overhang ticks on a part with a 43 mm flat
ledge; `--set` on an assembly ignored even for a name that does not exist; any `unit` text accepted and drawn as mm;
`cad add item` passing a non-existent object); (3) the reference documents are very long and dense (README 1,816 lines,
EXAMPLES 7,282, AGENTS.md 294 lines of long paragraphs mostly about frames and machines), so a maker leaving the
tutorial meets a wall; (4) no STL from the command line and no live 3D view of one's own design.

Compared with OpenSCAD: more files per part (.json and .js) and more ceremony (rules, no raw numbers), but in return a
printability check, hole sizes from standards, fit checks and a 3MF in seconds, none of which OpenSCAD gives. Compared
with plain JSCAD it is strictly more. A maker who likes "every number has a reason" will stay; one who wants to sketch
a box quickly may give up at the raw-number rule or at the length of the README.

## Scores

| Dimension | Score | Reason |
|---|---|---|
| onboarding | 5 | One non-interactive command, ~10 s to a passing check, tutorial accurate to the word. |
| error_messages | 4 | Most mistakes named with file, field/line and a fix; gaps on units, assembly --set, add item, some did-you-means. |
| docs_accuracy | 3 | Tutorial exact; EXAMPLES ch.3 breaks the template's example; small mismatches. |
| workflow_speed | 5 | Checks 1.3-4 s, export 1.4 s, preview 12-17 s, link 1.4 s on a loaded 8 GB laptop. |
| output_quality | 4 | Closed, oriented 3MF/STL with matching volume; no material in the 3MF; uncentred placement. |
| overall_usability | 4 | Excellent first hour; reference docs' size and advanced chapters' collisions are where makers stall. |

## Strengths

- Fastest start measured for a CAD kit: create 3.6-4.7 s, first check 3.1-5.2 s, no prompts, 0 vulnerabilities.
- TUTORIAL.md is executable truth: every command, file and message reproduced exactly.
- Error messages name the field or line and usually the fix: `"thick" = "x1c.line * * 12": unexpected "*" (…json: variables.thick.value)`; `variables.lip.valeu: not allowed here (did you mean "value"?)`; a wrong import lists the allowed modules; JS errors carry file:line.
- Print knowledge built in: `v.fixings.hole('M4', …)` sized from the standard plus hole compensation, drawn as a teardrop when lying down, and the check says which rule each figure rests on.
- Fit checks are simple and honest: an overlap is reported in mm3 with the wanted range and the part.
- Exports are clean: 690 triangles, 0 unmatched edges, volume 26,908 mm3 in both the 3MF and the STL decoded from the link.
- The live view is served safely: 127.0.0.1 only, traversal 404, cross-origin POST refused 403.
- Edit commands (`cad add item`, `cad set … band.at=[…]`, `cad add fit`) keep the file's layout and report schema checks.

## Findings (most severe first)

### F1 (high, reproduced). EXAMPLES chapter 3 overwrites the template's lid and shadows its box, breaking the shipped lidded-box example
- Where: packages/cad/EXAMPLES.md:126-212 (writes `projects/home/objects/lid.json`, `lid.js`, `assemblies/box.json`) against packages/create-rulecad/template/projects/home/objects/{box,lid}.* and assemblies/lidded-box.json.
- Evidence: in a fresh create-rulecad workspace, writing ch.3's files as EXAMPLES says ("They start from a workspace `npm create rulecad my-designs` makes … run in order"): `lid.json`, `lid.js` already exist and are replaced. Then `npx cad check home/lidded-box` gives `! The lid sits on the box's rim: closest gap 1.6 mm, wanted 0 to 0.2 mm` and `✗ Lid screwed to the box: no holes found in lid.body …`; `npx cad values home/box` gives "cad values doesn't work on an assembly": the template's box object is shadowed. Same files at e71ed25.
- Impact: a maker following the docs loses the template's lid (and any edits made to it) and gets a failing example they never touched.
- Fix: rename ch.3's objects (`hinge-base`, `hinge-lid`, assembly `hinged-box`); refuse an assembly named like an object; test EXAMPLES on top of the real template and re-check every template design.

### F2 (medium, reproduced). Overhang checks tick a part with a 43 mm unsupported flat underside
- Where: packages/printcheck/printcheck.mjs:122,133,236 (flat undersides are excluded from both the facet and the sliced overhang measures and left to the ledge check).
- Evidence: `projects/mist/objects/mushroom.js` (stem r 5, 70 tall, disc r 48 on top) and `overhang.js` (a T): `✓ no overhangs past 45°`, `✓ every layer lies within 45° and a line of the one below`, plus `! a ledge at z 70 reaches 43 mm out … it droops`; exit 0. A 60° leaning slab: `✓ 3150.5 mm² of facets lean past 45°` (a tick on a problem). Same at e71ed25.
- Impact: two ticks contradict the one warning; a maker scanning for crosses prints spaghetti.
- Fix: word the ticks for what they measure ("no sloped overhangs past 45°; flat undersides below"), or drop the tick when a ledge warning follows.

### F3 (medium, reproduced). `cad check <assembly> --set …` is silently ignored, even for names that do not exist
- Where: packages/cad/bin/cad.mjs, assembly check path; same at e71ed25.
- Evidence: `npx cad check home/headphones-on-hook --set hook.reach=60` and `--set nonsense=60`: same output, weight 33.9 g unchanged, exit 0. On an object, `--set reach=26` and `--set nonsense=1` are refused clearly.
- Impact: a maker trying a size in its assembly believes the fit passed at the new size.
- Fix: apply `item.var=` to the item's variables (same tweak rules) or refuse `--set` on assemblies.

### F4 (medium, reproduced). The `unit` field is free text: "in", "cm", "inch", "mmm" are accepted and the value is drawn as millimetres
- Where: packages/cad/schemas/object.schema.json:53 (`"unit": { "type": "string" }`).
- Evidence: lip `{ "value": 10, "unit": "in" }` used directly in the .js: `cad check mist/units` all ticks, exit 0; `cad values` prints "lip 10 in". Only when added to a mm value does the units check warn ("adds in to mm").
- Impact: makers used to inches or cm get a part 25.4x or 10x off without warning.
- Fix: an enum of known units in the schema; convert or refuse non-mm lengths; warn on unknown units.

### F5 (medium, reproduced). `cad add item` checks pass an object that does not exist
- Evidence: `npx cad add item home/headphones-on-hook id=x object=headphone-hok --dry-run` prints `✓ matches the assembly schema` and `✓ the names in items.2 are all in home/headphones-on-hook`. A hand-written wrong object later gives "no design at projects/home/objects/headbnd.{js,json}" with no suggestion; a wrong part gives "no such band.bdy" with no list of parts.
- Impact: AGENTS.md tells agents to write assemblies with these commands because each checks its edit first; this check is false assurance.
- Fix: resolve `object` against the project's objects in the edit check, with did-you-mean; list an item's parts when a part is not found.

### F6 (medium, read + reproduced). The reference documents are too large for a maker to leave the tutorial into
- Evidence: README 1,816 lines; EXAMPLES 7,282 lines (chapters 12-16 are robot arms, quadrupeds and aluminium frames); AGENTS.md 294 lines whose "Fits" section is mostly frames and racking. To find the call forms for `v.fixings.hole` and `cad add item` I needed AGENTS.md, help and the tutorial. `cad help` is one 110-line page; `cad help check` prints the same; `cad check --help` is refused.
- Impact: the step after the tutorial is where makers give up.
- Fix: a short "Your own part" page (shapes, holes, rounds, chamfers, a fit) between TUTORIAL and EXAMPLES; per-command help; split AGENTS.md into core and frames.

### F7 (medium, suspected). The 3MF keeps the design's origin and moves it to the bed centre, so a part drawn from its corner lies off-centre or off the plate
- Evidence: `exports/mist/long@0.1.0.3mf` (35 x 200 x 48 mm drawn from 0): mesh y 0..200, build item `transform="… 128 128 0"`, spanning y 128..328 on a 256 mm bed, while `cad check` says "fits the bed". Not checked in Bambu Studio (not installed), which may re-arrange on import.
- Fix: centre each object's bounding box on the plate when writing the 3MF.

### F8 (low, reproduced). No STL from the command line; STL needs the public web page
- Evidence: `npx cad export home/headphone-hook --stl` -> "no option --stl (did you mean --ttl?)". README:5 "an STL from the model's link". `@rulecad/model-link` `stl()` can write one.
- Fix: `cad export --stl`; say in the tutorial that the 3MF opens in any slicer.

### F9 (low, reproduced). The 3MF does not carry the material
- Evidence: unzipped `headphone-hook@0.1.0.3mf`: no filament or material in `Metadata/model_settings.config` or the model; the design says PETG.
- Fix: write the material as metadata and a filament type in Bambu's project config.

### F10 (low, reproduced). A large overlap is called a "press fit"
- Evidence: forcing `reach=26`: `! The band sits on the arm …: press fit, 1828.236 mm³ overlap, wanted 0 to 1 mm`.
- Fix: "press fit" only under a small interference depth; otherwise "overlap".

### F11 (low, reproduced). Smaller message gaps
- Misspelt rule set `headphone` (file `headphones.json`): "no rule set headphone (rules/headphone.json)", no did-you-mean. Misspelt hole option `dpeth`: "needs depth" without naming the unknown key. Misspelt kind `clearnce`: lists the kinds, no did-you-mean. `x1c.lien`: no did-you-mean.
- Open polyhedron: only a warning ("holes in the surface (slicers may repair them)"), and polyhedron face indices are reported as "numbers that should be variables".
- `cad export --open` without Bambu Studio: raw macOS "Unable to find application named 'Bambu Studio'".
- `optimise --watch`: POST /stop returns 200 but the page keeps serving for ten minutes until Ctrl-C.

### F12 (low, reproduced, first sitting). Tutorial and template mismatches
- Tutorial step 1 says one design (two arrive) and shows 6 result lines (11 printed). `cad rules home/soap-tray` lists all 30 x1c rules, not "the rules the design uses", and cites repo paths. The template's `chamfer` variable is never used by the template .js, and nothing warns a design has no chamfer although AGENTS.md says to chamfer bottom edges. The workspace README does not mention TUTORIAL.md or EXAMPLES.md (they live only in node_modules/@rulecad/cad).

## Version skew
Morning: npm cad 0.7.92 / create-rulecad 0.3.27 against the repo's 0.7.97 / 0.3.28; by 16:35 npm had 0.7.97 / 0.3.28.
A workspace made earlier keeps 0.7.92 until `npm update`. F1-F5 reproduce at e71ed25.

## References checked
- 3MF core spec (unit="millimeter", build item transform, component paths) and the Bambu production-extension layout, against the unzipped XML.
- Closure: every directed edge matched by its reverse; signed-tetrahedron volume (26,908 mm3 both formats; PETG 1.27 g/cm3 gives 34 g against the check's 33.9 g).
- M4 clearance 4.5 mm (ISO 273 medium) as cited by the check.

## Coverage
- Read fully: TUTORIAL.md, workspace README.md, EXAMPLES chapters 3 and 5, the generated 3MF files; AGENTS.md first 140 lines.
- Skimmed: rest of AGENTS.md, README.md (headings, units and --set passages), EXAMPLES headings, cad help, printcheck.mjs:105-245.
- Not covered: EXAMPLES chapters 1, 2 (variants and release), 4, 6-16; `cad measure`/`match`; Windows; Bambu Studio import; the browser viewer's rendering (only fetched).
- Experiments: about 60 commands.

## Running log (raw notes, tidied at the end)

- 10:18 `npm view`: create-rulecad 0.3.27, @rulecad/cad 0.7.92 on npm (repo: 0.3.28 / 0.7.97).
- 10:19 `npm create rulecad@latest my-designs` in a non-TTY: 4.7 s wall, 19 packages, 36 MB node_modules, 0 vulnerabilities. Prints next steps. OK.
- 10:19 `npx cad check home/soap-tray`: 5.2 s, 11 ticks, copied rules/x1c.json. First success about 10 s after the first command. Excellent.
- Tutorial step 1 says "comes with one design, a soap tray" (two arrive: soap tray + lidded box) and shows 6 result lines (11 are printed). Low.
- Workspace README.md does not mention TUTORIAL.md or EXAMPLES.md at all (they are only in node_modules/@rulecad/cad/). AGENTS.md says "the full guide is @rulecad/cad's README".
- Step 2 `cad why`, `cad rules`: work (1.4-1.8 s). `cad rules home/soap-tray` lists all 30 x1c rules, not "every ... rule the design uses" (tutorial wording); many lines cite repo paths (examples/bench/...) the newcomer does not have.
- Step 3 `--set length=140`, `cad set length=120`: work; diff is one line.
- Step 4 `cad new home/hook`: works (1.9 s). Template declares a `chamfer` variable ("Bottom edges are chamfered") that the template .js never uses; check passes without remark.
- Step 4 tutorial files verbatim: check passes (3.4 s), preview 16.9 s (headless Chrome), export 2.6 s.
- Step 5 (mistake table): all six documented messages reproduced word for word (raw number, v.thik, x1c.lien, M44, "lable", no return). `x1c.lien` gets no "did you mean line?" where the others do.
- Step 6 (reference screw, `cad add fit`, assembly check): output matches the tutorial exactly (closest gap 0.295 mm). M3 hole instead of M4: fails with "overlap by 10.429 mm³ ... wanted 0.2 to 0.5 mm" (called a "press fit").
- Step 7 `cad link home/hook --md`: 1.4 s, one Markdown link, 3,432 characters in total.
- TUTORIAL: every command and file worked as written. Whole tutorial replayed in about 6 minutes of machine time.
- `cad help`: one 110-line wall; `cad help check` prints the same wall; `cad check --help` is refused ("no option --help: cad help lists them", exit 1).
- `cad chekc` -> did you mean "check"; `--sett` -> did you mean --set; `home/hok` -> "no design at projects/home/objects/hok.{js,json}" (no suggestion, no list).
- 16:25 (second reviewer) Own design: `cad new home/headphone-hook` (1.4 s); wrote rules/headphones.json (measured band 38 x 24 mm), .json with 6 variables, .js with two `v.fixings.hole('M4', ... into: '-x')` and a cylinder lip. First `cad check` passed with 13 lines (3.9 s), holes drawn as teardrops automatically. Preview 12.4 s, image clear and correct. Total from blank to checked part: about 10 minutes writing, mostly reading AGENTS.md/TUTORIAL for the `v.fixings.hole` call form.
- Fit: `cad new home/headphones-on-hook --assembly`, `cad add item ... id=hook object=headphone-hook` and `--id band --object headband` both forms work; `cad set ... 'band.at=[...]'` works; `cad add fit` works. Check 2.1 s: "closest gap 0 mm" (band rests on arm). Forcing reach=26: "overlap by 1828.236 mm3 ... press fit" -- correct fail but "press fit" wording for 1.8 cm3 of collision.
- FINDING: `cad check <assembly> --set hook.reach=60` and even `--set nonsense=60` are silently ignored (same output, weight unchanged, exit 0); on an object the same flags are refused with clear messages.
- Mistakes (workspace projects/mist/objects/*, outputs in /tmp/rulecad-review/scratch/journey-newcomer/m_*.txt):
  - unit "in"/"cm"/"mmm"/"inch" on a variable used directly in the .js: accepted silently, drawn as mm (exit 0; `cad values` shows "10 in"). Only flagged when added to a mm value in an expression ("units: adds in to mm"). FINDING.
  - no `rule` text: "! a variable has no rule saying why it is what it is: lip" (warn, exit 0). Good.
  - bad expression `x1c.line * * 12`: `"thick" = ...: unexpected "*" (file: variables.thick.value)` exit 1. Good.
  - rule set not in uses: names set, variable and file. Good. Misspelt set name `headphone` (file is headphones.json): "no rule set headphone (rules/headphone.json)" with no did-you-mean. Low.
  - misspelt key `valeu`: two schema lines, second says did you mean "value". Good.
  - plate 300 mm: "✗ 35 x 300 x 48 mm: bigger than the 256 mm bed" exit 1. Good (no hint that it fits diagonally or to split).
  - open polyhedron (5 faces): "! 4 edges with nothing on the other side: holes in the surface (slicers may repair them)" -- warn only; polyhedron face indices 3..7 are reported as "numbers that should be variables" (noise).
  - JS syntax error: message + file:line. Runtime TypeError: message + file:line. Wrong import: lists allowed modules. Misspelt fixings kind 'clearnce': lists valid kinds, no did-you-mean. Misspelt option `dpeth`: "needs depth" (doesn't say `dpeth` is unknown). All good to fair.
  - Overhangs: T on its stem (2 x 32.5 mm horizontal arms) and a mushroom (43 mm flat cap): BOTH print "✓ no overhangs past 45°" AND "✓ every layer lies within 45° and a line of the one below", plus one "! ledge ... droops" warning; exit 0. FINDING (contradictory ticks; cause printcheck.mjs:122/236 excludes flat undersides from both overhang measures and leaves them to the ledge check). A 60° leaning slab: "✓ 3150.5 mm² of facets lean past 45°" (a tick on a problem) then "! ... needs supports".
- Exports: `cad export home/headphone-hook` 1.4 s. 3MF unzipped: [Content_Types].xml, _rels, 3D/3dmodel.model (Bambu production extension, item transform "... 128 128 0"), 3D/Objects/object_1.model, Metadata/model_settings.config. Mesh: 343 vertices, 690 triangles, 0 unmatched directed edges, volume 26,908 mm3, bounds 0..35.04 x 0..70 x 0..48. Closed and oriented. No filament/material in the 3MF (PETG not carried).
- No STL from the CLI: `cad export --stl` -> "no option --stl (did you mean --ttl?)". README line 5: "an STL from the model's link". So STL needs a browser and the public page.
- 3MF placement: the mesh keeps the design's own origin and the item is translated to the bed centre (128,128). A part drawn from its corner (as mine) sits off-centre; a 200 mm part drawn from its corner spans y 128..328 on a 256 bed (exports/mist/long@0.1.0.3mf) while `cad check` says "fits the bed". Not verified in Bambu Studio (not installed): suspected.
- `cad export --open` without Bambu Studio: raw "Unable to find application named 'Bambu Studio'".
- Link: `cad link home/headphone-hook` 1.4 s; view link 6,106 chars, --md 6,164 chars. Decoded with model-link `decode` (tools/decode.mjs): title, version, material, orientation, rules sheet, quantised q=0.01, 690 triangles; STL from it closed, volume 26,908.4 mm3 (matches 3MF). Hinged box link 1,231 chars with motion (joint) data.
- Public viewer https://jonibach.github.io/rulecad/ 200, 20.6 KB.
- Live view: only `cad optimise --watch [port]` has one (no live view of an ordinary design; preview is a static PNG). EXAMPLES ch.5 arm with --watch 8097: page 200 (11 KB, EventSource events, frame/, mesh/, stop), binds 127.0.0.1, path traversal 404, cross-origin POST /stop 403 (good). POST /stop returns 200 but the server keeps serving ("ten more minutes, Ctrl-C"), had to kill it.
- EXAMPLES ch.3 (hinged box) followed in a fresh create-rulecad workspace: it writes projects/home/objects/lid.json and lid.js OVER the template's own lid (used by lidded-box), and adds assemblies/box.json named like the template's object box. After it: `cad check home/lidded-box` fails ("closest gap 1.6 mm, wanted 0 to 0.2"; "✗ Lid screwed to the box: no holes found"), `cad values home/box` -> "doesn't work on an assembly": the box object is shadowed. Same template and EXAMPLES at e71ed25. FINDING (high).
- ch.3 itself: check, --pose open, --sweep --steps 12 all pass in ~1.3 s; link carries the joint.
- ch.5 optimised arm: optimise 1.3 s, check 2.6 s with stiffness, convergence and peak stress; numbers plausible.
- `cad add item ... object=headphone-hok --dry-run`: "✓ the names in items.2 are all in home/headphones-on-hook" for an object that does not exist. Hand-edited wrong object: "no design at projects/home/objects/headbnd.{js,json}" (no suggestion). Wrong part name: "✗ fit hook.body / band.bdy: no such band.bdy" (no list of parts).
- npm now (16:35): @rulecad/cad 0.7.97, create-rulecad 0.3.28 (skew from the morning gone). Fresh create 3.6 s, first check 3.1 s.
- Repo (e71ed25) still has: assembly --set ignored; mushroom overhang ticks.
REPORT COMPLETE
