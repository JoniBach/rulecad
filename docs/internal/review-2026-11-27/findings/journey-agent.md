# rulecad review: journey of an AI agent designing by the AGENTS.md playbook (unit: journey-agent)

STATUS: journeys A and B done; assessment written below.

Second reviewer of this unit, restarted 16:27 on 27 Nov 2026. The first left only an empty skeleton and a half-made
workspace (kept untouched at /tmp/rulecad-review/scratch/journey-agent/earlier-attempt/); nothing from it is used.

Workspace (left in place for replay): /tmp/rulecad-review/scratch/journey-agent/my-designs/
- made with `npm create rulecad@latest my-designs -- --yes` (create-rulecad 0.3.28, which installed @rulecad/cad
  0.7.97 from npm: npm had caught up with the repo by this afternoon), 10.7 s.
- every cad command was run through /tmp/rulecad-review/scratch/journey-agent/c.sh, which appends a line (time,
  command, exit, seconds) to /tmp/rulecad-review/scratch/journey-agent/log.tsv.
- my mesh checker for exported 3MFs (volume, bounding box, closed by directed-edge pairing):
  /tmp/rulecad-review/scratch/journey-agent/tools/mesh3mf.py

## Journey A: a two-part case for a 50 x 30 mm board (projects/boardbox)

Files: rules/devboard.json, rules/usb_c.json (my rule sets), objects board (reference), plug (reference: the largest
USB-C overmold), base, lid; assembly assemblies/case.json (base, board, lid, plug; 4 fits; 2 fastens).

Timeline: 16:27 start, 16:36 a checked, previewed, exported case. About 9 minutes, 47 cad commands (most of them
1 to 7 s), 8 non-zero exits:
1. `cad rules check devboard usb_c`: I had guessed a `"part"` field; the error named the allowed list. Fixed in one edit.
2. `cad check boardbox/case`: `"x1c.fit": no item or rule set "x1c"`: the assembly made by `cad new --assembly` has
   no `uses`, and `cad add fit ... --max x1c.fit` had said "the names in fits.1 are all in boardbox/case" (finding A3).
3. to 7. The USB-C opening did not clear the plug: a real design mistake of mine, caught by the fit check against
   a reference plug I added (finding A1, A2).
8. `cad remove boardbox/base usb_roof`: no command removes an object's variable (finding A6).

Independent inspection of the exports (mesh3mf.py): base 10,915 mm3, 55 x 44.24 x 18.6 mm, closed (0 unpaired
edges); lid 4,320 mm3, 55 x 44.24 x 4 mm, closed. Hand estimate of the base's volume from its dimensions: about
10,400 mm3, within 5 %. `cad list`'s 13.8 g and 5.4 g agree with those volumes at PLA's 1.24 to 1.26 g/cm3.
Pictures looked at: base.png, case.png, case-exploded.png (all correct and readable; the exploded view is the one that
shows the inside).

What the checks did well here: the fasten check found the board's four holes and the lid's two by itself, chose
M2.5x5 and M2.5x8 caps, gave thread engagement (7.6 and 13.3 turns), head seats, hex-key access, assembly order
("board screws before lid"), and `cad list` counted screws, inserts and grams. An overlap of the lid's lip with the
walls (fit = -0.1, deliberately) was caught as a 32.7 mm3 overlap. Estimates in my rule sets were flagged at the
assembly with the `cad measured` command to settle them.

## Journey B: a geared winder, 12 to 36 teeth, on a base plate with shaft bores (projects/winder)

Files: rules/shaft5.json (5 mm h6 shaft), objects pinion (12 teeth, module 1.5, knob), wheel (36 teeth, spool drum and
45° flange, `"engine": "manifold"`), plate (two press-fit bores from `v.shapes.shaftBore`, anchors at the centre
distance), shaft (reference, anchored `seat`); assembly assemblies/drive.json: revolute `crank`, revolute `spool` with a
`mesh` on `crank`, two fixed shaft joints, engage fits, press fits that fasten, poses home and turned.

Timeline: 16:35 start, 16:40 a checked and swept train (6 minutes, about 30 cad commands), then 16:40 to 16:42 three
deliberate mistakes injected. Non-zero exits: the undercut refusal (12 teeth need shift 0.30: the message says so,
fixed in one `cad set`); `cad add pose` with `id=` (it takes `--name`); one bad rule name of mine (`x1c.lift`); one
real puzzle (finding B2) that cost about 4 minutes and an `npm install manifold-3d`.

Gear figures checked by hand (standard involute formulas: inv αw = 2(x1+x2)tanα/(z1+z2) + inv α, a = a0 cos α / cos αw,
contact ratio from tip and base radii, extra backlash 2Δa tan αw; as in ISO 21771 and KHK's gear technical
reference), script in this log: working pressure angle 21.787°, zero-backlash centre 36.431 mm (kit: 36.431), contact
ratio 1.449 at that centre (kit: 1.45), backlash 0.15 + 2 × 0.019 × tan 21.79° = 0.165 mm (kit: "0.165 mm reckoned",
0.166 to 0.169 as drawn). All agree.

Injected mistakes, and what the checks did:
| Mistake | Caught? |
|---|---|
| Lid lip 0.1 mm too big for the base (A) | yes: overlap 32.7 mm3, fit out of range |
| USB-C opening 3.45 mm too low (A, real, mine) | only once I modelled the plug (A1, A2) |
| Plate centre distance 0.3 mm short (B) | yes: "0.281 mm closer than these gears need ... the teeth jam", and the teeth crossing in 12 of 12 steps |
| Wheel lifted one face width + a line clear of the pinion (B) | NO (B1): mesh check, play and sweep all pass |
| A 3 typed into plate.js | yes: "numbers in plate.js that should be variables: line 7: 3"; `(2 + 2) * 2` passes (B6) |

## Findings

### A1 (medium, docs; reproduced) `wallOpening`'s `at` is the centre of the opening and the gable is added above `height`, but the shapes README says neither
- Where: node_modules/@rulecad/shapes/README.md, "Print-aware features" (the intro says "Each starts at a point on a
  face (`at`)"; the example `wallOpening({ width: 12.75, height: 6.9, depth: v.wall, at: [x, 0, z], ... })` and the
  line "An opening wider than the printer's `bridge` rises at 45° each side to a flat that wide").
- What happened: I read `at` as the bottom of the opening on the face, and put it at socket centre - height/2. The
  opening came out 3.45 mm low and the plug overlapped the wall by 17 mm3. A second guess (that the gable eats into
  `height`) still left 1.4 mm3. Only reading the source afterwards (shapes/features.mjs:89-99, JSDoc "centred on at";
  `top = height / 2 + rise`, so the opening is `height + (width - bridge)/2` tall) explained it.
- Cost: 5 failed checks and about 3 minutes; an agent without a plug in its assembly would have shipped a case whose
  USB-C opening is 3.45 mm low, with every check green (the base alone passes all its print checks).
- Fix: in the README say "`at` is the centre of the opening on the outer face" and "the roof adds (width - bridge)/2
  above `height`", and add a line to the AGENTS.md enclosure advice (see A2).

### A2 (medium, check coverage; reproduced) Nothing checks that a cable, button or card can reach the board through the case unless the agent thinks to model the mating part
- The case's own checks and the assembly check (base, board, lid, fits, fastens) all passed with the opening 3.45 mm
  low (the first run of `cad check boardbox/base` and the first `cad check boardbox/case` before the plug item). They
  were caught only after I added a reference object for the largest USB-C overmold and a fit `plug` vs `base`
  `--min x1c.fit`.
- AGENTS.md says "make a `fit` assembly with the thing it fits as a `reference` object", which covers the board, but
  says nothing about the things that plug into the board; there is no USB-C (or USB-A, barrel jack, SD card, button)
  rule set in @rulecad/rules, so the agent must research and write the connector figures itself (I wrote
  rules/usb_c.json).
- Fix: one AGENTS.md bullet under "Fits": "an opening is checked by fitting what passes through it: model the largest
  plug (or the finger, the card) as a reference and fit it against the case with a minimum gap". Ship `usb-c`
  (receptacle and the spec's overmold limits), `usb-a`, `usb-micro`, `barrel-5.5` rule sets, and ideally a reference
  `v.shapes.plug('usb-c')`.

### A3 (medium, api; reproduced) `cad add fit` says a rule name resolves when the assembly cannot resolve it; `cad new --assembly` makes an assembly without `uses`
- Repro: `cad new boardbox/case --assembly`; `cad add fit boardbox/case --a lid --b base --min 0 --max x1c.fit` prints
  "✓ the names in fits.1 are all in boardbox/case"; then `cad check boardbox/case` exits 1 with `"x1c.fit": no item or
  rule set "x1c" (items: base, board, lid; uses: none)`. The template's own lidded-box.json has `"uses": ["x1c"]`,
  and AGENTS.md says fits take "ranges from rules", so this is the first thing an agent writes.
- Fix: make `cad new --assembly` write `"uses": [<project's printer>]` as `cad new <object>` does, and have the edit
  check resolve rule names the same way `cad check` does (or say which `uses` to add).

### A6 (low, api; reproduced) No command removes an object's variable
- `cad remove boardbox/base usb_roof` → "there is no assembly boardbox/base". `cad set --new` adds one; removing it
  means hand-editing the .json that AGENTS.md asks agents not to write by hand (that rule is for project and assembly
  files, but the asymmetry still forces a hand edit).
- Fix: `cad remove <project>/<object> <variable>`, refused while other variables or objects read it.

### A7 (low, robustness; reproduced) The overlap finding has no place
- `cad check boardbox/case --json`: the `overlap` finding is `{"level":"fail","code":"overlap","refs":{"overlaps":[{"a":
  "base.body","b":"plug.body","volume":1.386}]}}` with no `at` or `box`, although the project's convention is that
  findings carry where they are. To find a 1.4 mm3 overlap I had to move the plug ±1 mm and re-run twice.
- Fix: add the overlap's bounding box (`box`) and centroid (`at`) to each overlap; the intersection is already computed.

### B1 (high, correctness; reproduced) The gear `mesh` check passes a pair whose teeth are not in the same plane: it never checks that the faces overlap along the axis
- Repro (workspace above): in projects/winder/objects/wheel.json set `"anchors": {"axis": {"at": [0, 0, "0 - width - x1c.line"]}}`
  (the wheel sits 6.42 mm higher, its teeth wholly above the pinion's), and drop the wheel's engage fit; then
  `npx cad check winder/<assembly> --sweep --steps 12` exits 0 with "crank and spool: contact ratio 1.45: 1.45 pairs of
  teeth share the load", "as drawn, 0.166 to 0.169 mm of play at the pitch circle", and "sweep crank ... nothing
  collides". The gears cannot touch: the crank turns nothing.
- With the engage fit in place, a bigger lift (12 mm) was caught only indirectly ("The wheel down its shaft: not on at
  all"), because the wheel then left its shaft. A printed axle or a long shaft hides it. The worked example (EXAMPLES
  chapter 8) puts an engage fit on the pinion only.
- Fix: in the mesh check, project both gears' face widths onto the common axis and fail when the overlap is below
  the narrower face (warn under, say, 80 %); report "faces overlap X of Y mm". Also check the axes are parallel.

### B2 (medium, robustness; reproduced, cause partly inferred) A JSCAD-built gear with a drum reports a 39 to 92 mm3 overlap with a shaft that sits in its bore; the same design with Manifold reports none
- Repro: wheel.js as in the workspace (spur with `bore: 5.5`, a drum and a flared flange unioned on, the bore cut
  through) without `"engine"` in wheel.json; an assembly with the wheel at the origin and the 5 mm shaft at [0,0,-5]:
  `cad check` → "✗ wheel.body and s.body overlap by 39.018 mm3" (92.3 mm3 in the real assembly). The pinion, built the
  same way with a knob, does not overlap its shaft. With `"engine": "manifold"` (after `npm install manifold-3d`):
  "✓ no parts overlap". My inspection of the exported JSCAD mesh (tools/mesh3mf.py and a scan for horizontal faces
  within r < 2.6 mm of the axis) found no material in the bore; the JSCAD mesh has 188 unpaired directed edges
  (T-junctions) against 15 for Manifold's, and the wheel's own check said "16 hairline seams under 0.01 mm". So the
  overlap is very likely a false failure from the overlap test on a JSCAD mesh with seams.
- Cost: about 4 minutes and an unplanned install; an agent with less patience widens the bore (a worse part).
- Also: AGENTS.md says "the workspace can switch them to Manifold (faster, watertight) without touching the design", but
  a new workspace does not have manifold-3d and the switch is per object (`"engine"`) or an environment variable.
- Fix: make the template install manifold-3d and default `"engine"` to it (the docs already prefer it); or make the
  overlap test tolerant of seams (run it in Manifold when present, which it was here only after the install).

### P1 (medium, docs; read) AGENTS.md is 30 KB, half of it about frames and machines, and silent on the two commonest small-part jobs (enclosure openings, gear pairs)
- `wc`: 296 lines; the "Fits" section is 141 lines, of which about 110 are beams, joins, guides, belts, panels, jigs
  and kits; "Machines" 25 more; 101 lines mention frame/beam/join/guide/belt/slot. "gear" appears only in "a gearbox's
  play"; nothing says how two gears mesh in an assembly (`mesh` on a joint) or that an opening should be checked
  against what passes through it. The shipped docs behind it are 1.2 MB (cad README 185 KB, EXAMPLES.md 490 KB).
- What actually got me through: AGENTS.md's first 100 lines (rules first, no raw numbers, `v.fixings`, fasten,
  joints/poses/sweep pointers), then EXAMPLES chapters 6 and 8 and the README's "Joints and poses" and `v.*` list.
- Fix: a 60 to 80 line core AGENTS.md (the five steps, shapes, fits, fasten, joints, talking to the person) and
  topic files (`cad agents frames|machines|boards|gears|enclosures|optimise`), each pointing at its EXAMPLES chapter.
  Add an "Enclosures" topic: board as reference, plug as reference, `wallOpening` (centre, roof), insert bosses, lid.

### B3 (medium, traceability; reproduced) Seats drawn with `v.shapes` (`shaftBore`) are not reported by `cad check`, so a press fit resting on an estimate goes unsaid
- plate.js draws its shaft bores with `v.shapes.shaftBore(5, { fit: 'press', printer: v.x1c })`, which returns
  `{ diameter: 5.06, kind: 'estimate' }` (seen only via my own `console.log`). `cad check winder/plate` lists no
  finding for the bores; contrast `v.fixings.hole`, whose every call is reported with the rule and its kind. The
  assembly's estimate warning lists only rule-set entries (devboard.*, usb_c.*), not this one.
- Fix: have `v.shapes` seat helpers (shaftBore, bearingSeat, plainBearing, pulleyBore) report a `*.drawn` finding as
  `v.fixings` does, so press/slide fits resting on estimates surface in the check and in `cad measured --table`.

### A8 (low, consistency; reproduced) Object checks do not flag estimates; a reference board's fab-drilled holes get the printer's hole compensation
- AGENTS.md step 1: "something nobody has published goes in as `"kind": "estimate"`, and the check will flag it".
  `cad check boardbox/board` (every value from rules/devboard.json, all estimates) said nothing about them; only the
  assembly check did ("! uses estimates, not measurements: devboard.width, ..."). Fine in practice, but the object
  check is where an agent looks first.
- The reference board's M2.5 holes, drawn with `v.fixings.hole('M2.5', { kind: 'clearance' })`, came out 3.0 mm
  ("plus x1c.hole_comp 0.1 mm across, since a printed hole comes out small"), and the fasten check then measured "an
  M2.5 clearance hole as drawn (m2_5.clearance 2.9 mm and x1c.hole_comp 0.1 mm)". For a `"role": "reference"` object
  (not printed) the compensation is wrong; harmless here.
- The cad README's list of kinds ("spec, default, community or measured") omits `estimate` and `derived`, which
  AGENTS.md and the checks use.

### B4 (low, robustness; reproduced) A fit's minimum equal to the designed gap flips between pass and warn
- `fits.4` (`pinion` vs `plate`, `min: plate.lift` = 0.2, the gap the joint places it at) passed ("closest gap 0.2 mm")
  in the normal assembly but warned ("closest gap 0.2 mm, wanted 0.2 to any mm") when the plate's centre was moved
  0.3 mm, which does not change that gap. Floating-point noise on an exact bound. Fix: compare with a tolerance
  (1 µm), or say so in the message.

### B5 (low, usability; reproduced) Small command-syntax traps
- `cad add pose winder/drive id=home crank=0` → usage error: pose takes `--name home`, unlike items, joints and fits
  (`id=`). AGENTS.md lists `cad add fit|joint|item|beam|pose|...` together, implying one form. The usage line fixed
  it in one try.
- A bad rule name in a fit (`--min x1c.lift`) is accepted by `cad add` and reported by `cad check` as `"x1c.lift"
  isn't a number` rather than "x1c has no rule lift".

### B6 (low, check; reproduced) The no-raw-numbers check is defeated by arithmetic on 0, 1 and 2
- `size: [v.length + 3, ...]` → "✗ numbers in plate.js that should be variables: line 7: 3"; `v.length + (2 + 2) * 2`
  → "✓ every measurement is a variable". A lint, so low, but agents under pressure do exactly this. Fix: flag constant
  sub-expressions other than `x / 2`, `x * 2`, `1 - x` patterns, or flag any numeric literal outside a small allowed set
  of idioms.

## Assessment

### How effective the kit is for an agent, concretely
- Two non-trivial designs, each with an assembly, fits, fastens or joints, a sweep, previews and exports, in 9 and 6
  minutes of wall time and about 100 cad commands in all; every command but sweeps ran in 1 to 7 s (sweep 16 s).
- The checks caught 3 of the 4 real or injected geometry mistakes outright (lip interference, short centre distance,
  low USB opening once the plug existed), missed 1 (gears in different planes: B1), and raised 1 false failure
  (B2). The fasten check is the standout: it worked out screw lengths, thread engagement, head seat, key access and
  assembly order without being told any of them, and its numbers were right.
- Messages are written to be acted on: the undercut refusal names the shift, the rules check lists the allowed parts,
  the manifold error names the install, the estimate warning names the `cad measured` command. I never needed the
  library source to recover, except to understand `wallOpening` (A1) and the phantom overlap (B2).
- What the playbook did not prepare me for: openings and things that plug in (A1, A2), how gears mesh (B1 would have
  been found by an agent told "check the faces overlap"), the engine switch (B2), and the size of the documents
  (P1).

### What would make it twice as effective
1. A short core AGENTS.md with topic files on demand (P1), including an enclosure topic and a gear-train topic.
2. Close the mesh check's axial blind spot (B1) and the JSCAD false overlap (Manifold by default, B2).
3. Reference parts for what plugs in (USB-C, USB-A, micro-USB, barrel jack, SD card) and an "opening" fit idiom (A2).
4. Locations on every overlap and fit finding (A7), so an agent can fix without probing.
5. `cad new --assembly` writing `uses`, and `cad add` validating names exactly as `cad check` resolves them (A3).
6. Seat helpers in `v.shapes` reported in the check like `v.fixings` (B3).

## Strengths worth keeping
- The fasten check: found holes by itself, chose M2.5x5 and M2.5x8 caps, 7.6 and 13.3 turns of engagement, the hex
  key's reach and the assembly order; `cad list` counted screws, inserts, packs and grams (agreeing with my volumes).
- Gear mesh numbers match textbook formulas to the third decimal (centre 36.431 mm, contact ratio 1.45, backlash
  0.165 mm), and the undercut refusal gives the shift needed.
- Edit commands (`cad new`, `add`, `set`) keep files valid, say what they changed, and refuse with the reason.
- Fast feedback: 1 to 7 s per check on a loaded 8 GB machine; the enclosure from nothing in 9 minutes.
- Previews are clear and the exploded view shows the inside of a closed assembly; exports were closed meshes with the
  right size and volume.
- Rules-first discipline really works for an agent: every dimension traces to a rule, estimates are flagged at the
  assembly with the command that settles them.

## Scores
- playbook_quality 3: right principles and commands, but 30 KB and frame-heavy, silent on openings and gears.
- discoverability 3: the `v.*` list and EXAMPLES chapters 6 and 8 got me there; finding them in 1.2 MB of docs is luck.
- check_effectiveness 4: caught most mistakes with numbers; one high miss (B1) and one false failure (B2).
- iteration_speed 5: seconds per command, two designs in 15 minutes.
- result_quality 4: both designs check, print-clean, sized from rules; the case's USB opening needed my own plug model.
- overall_effectiveness 4.

## Coverage
- Read fully: the workspace's AGENTS.md, README.md, CLAUDE.md, the template's home project, `cad help`;
  @rulecad/shapes README (Enclosures, Seats, Print-aware, Booleans); EXAMPLES.md chapters 6 and 8; cad README
  "Joints and poses" and the `v.*` list; fixings README "Seats"; gears README introduction and "The gears".
- Skimmed: cad README outline, rules README table, EXAMPLES outline.
- Source read only afterwards to explain a finding: shapes/features.mjs wallOpening (A1).
- Not covered: `cad link` (the run was refused by this session's permission classifier, so links were not tested),
  `cad release`, `cad show`, a flexure latch (time), the pcb engine (needs @rulecad/pcb, not installed by the template).
- Experiments: about 105 cad commands (log.tsv), 4 Python checks of meshes and gear formulas.

REPORT COMPLETE
