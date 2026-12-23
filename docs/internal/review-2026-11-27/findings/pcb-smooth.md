# Review: pcb and smooth (unit pcb-smooth)

Progress: all files in scope read (see Coverage). Report complete.

## Findings (added as found)

### F1 (high, reproduced) smooth: finishCircuit lays acute-corner fill copper without any clearance check, so it can short to another net
- Where: packages/smooth/finish.mjs:60-66 (clearOf) and :230 (the fill call).
- What: `clearOf(a, b, layer, w, n, was)` fails a run only when `d < w/2 + clear` AND `d < before(...)`. With no `was`
  (the fill call at line 230 passes none), `before()` returns `-Infinity`, so `d < -Infinity` is never true and every
  obstacle of another net is ignored. core.mjs's equivalent (`!(was && d >= before)`) gets this right; finish.mjs
  inverted the default. The outline's segment test has the same hole (only `inside(outline, a/b)` still holds).
- Repro: scratch/pcb-smooth/fill-clear.mjs: one net-A track with a 60 degree bend at (8,5), a 0.02 mm-radius pad of net B
  outside both arms. Output:
  `pad B at (7.72,5.17): arms' copper to pad B 0.062 mm (clearance 0.05); fills 1, left 0; fill copper to pad B 0.007 mm`
  `pad B at (7.82,5.11): ... fills 1, left 0; fill copper to pad B -0.075 mm` (overlap: a short).
  finishCircuit reports the corner as filled and nothing in `left`.
- In @rulecad/pcb: finishTracks re-runs tscircuit's checks and undoes fills in new errors (scratch fill-drc.mjs shows
  runAllChecks does flag "Pad R1.pin2 and trace ... too close (0.007mm)" and "overlaps ... (accidental contact)"), so a
  board built by pcb is protected; a standalone @rulecad/smooth user (the README's documented API) is not, and in pcb
  fills that could have been placed safely elsewhere are just dropped.
- The test file has no negative case for fills (smooth/test.mjs:123-132 only checks a fill appears).
- Fix: `before = was?.length ? min(...) : Infinity` (or mirror core's `!(was && d >= before)`); add a test with a
  foreign pad beside a fill.

### F2 (medium, reproduced) smooth(): no input validation; a track with no width, or a NaN or negative clearance, is straightened straight through a pad
- Where: packages/smooth/core.mjs:32 (smooth), :66-74 (clear): `r = w / 2` is NaN when a route point has no `width`,
  and `d < NaN` is false, so nothing is ever in the way; likewise `clearance: NaN` or `-1`.
- Repro: scratch/pcb-smooth/smooth-adv.mjs. Baseline (pad of net B under the straight run): 3 points kept. Same route
  without `width`: 2 points (straightened through the pad). `clearance: NaN`: 2. `clearance: -1`: 2.
- Impact: the plain-geometry API (README: "For any other board description, smooth(tracks, obstacles, ...)") silently
  produces shorts on malformed input. Circuit JSON from pcb always carries widths, so pcb boards are not affected.
- Fix: refuse a wire point without a finite width > 0 and a clearance/edge that is not a finite number >= 0, with a
  plain message, as pcb's `mount()` already does.

### F3 (low, reproduced) smooth(): an obstacle's own `clear` larger than about 1 mm is missed by the spatial query
- Where: packages/smooth/core.mjs:67-68: `reach = r + Math.max(clearance, edge) + 1` ignores per-obstacle `clear`.
- Repro: smooth-adv.mjs: an obstacle with `clear: 2.5`, 2.1 mm from the straight run: the track is straightened (2
  points), though the run is inside its clearance. pcb only uses `clear` of 0 and 0.2, so pcb boards are unaffected.
- Fix: include the largest `clear` among obstacles in `reach` (or file each obstacle's box grown by its own clear).

Smooth's strengths, measured: deterministic for the same input (two runs byte-identical); 30 random wiggly tracks
(smooth-adv.mjs) went from a least gap between nets of 0.069 mm to 0.106 mm, i.e. never closer than before. The
result depends on the order tracks are given (greedy, documented implicitly): expected, not a defect.

### F4 (high, reproduced) A fresh `npm install @rulecad/pcb` is 831 MB and 363 packages, pulls the whole tscircuit framework (CLI, runframe, eval, a SPICE engine), eight copies of React, a native `sharp` build script and a git dependency over SSH
- Where: packages/pcb/package.json dependencies (`"tscircuit": "0.0.3031"`, pinned so the Gerber writer's peer is
  satisfied: README lines 189-191); the git dependency comes in through `@tscircuit/capacity-autorouter@0.0.982`.
- Repro (outside the repo, /tmp/rulecad-review/scratch/pcb-smooth/fresh, since deleted):
  `npm install @rulecad/pcb@0.5.5` -> `added 363 packages in 35s`; `du -sh node_modules` -> `831M`;
  `find node_modules -path '*node_modules/react/package.json' | wc -l` -> 8; biggest: tscircuit 146M,
  @tscircuit/runframe 131M, @tscircuit/cli 90M, @tscircuit/eval 63M; npm 11 warns
  `sharp@0.32.6 ... install scripts not yet covered by allowScripts`; `npm ls react` shows
  `@tscircuit/pcb-trace-linter@0.0.1 (git+ssh://git@github.com/tscircuit/pcb-trace-linter.git#4c035f9...)` also
  pulling @tscircuit/core and React 18. The lockfile records it as `git+ssh://` (package-lock.json:2640).
- It does work: a smoke board (two 0603s, a track, an M2 hole) rendered and gave 13 fab files.
- Impact: the README's "React may be installed alongside them, unused" (lines 11-12) understates it badly. A JS
  developer who wants one board library gets most of a gigabyte; any machine without git (some CI images, Docker
  slim images) or behind a firewall that blocks GitHub fails to install at all; an advertised kit will meet this on
  its first `npm install`. In a browser/IDE future it is a non-starter.
- Fix: drop the direct `tscircuit` dependency (satisfy circuit-json-to-gerber's peer with `overrides`/a
  `peerDependenciesMeta` optional note, or vendor/fork the Gerber writer, which is small); make pcb's heavy parts
  optional (`optionalDependencies` or a separate `@rulecad/pcb-route` package for the autorouter); say the real size
  in the README.

### F5 (medium, read + reproduced) The Node version pcb needs is stated three ways, and a direct dependency says Node 24 only
- packages/pcb/package.json: `"engines": { "node": ">=20.6" }`; README line 184: routing needs Node 22; circuit.mjs:1132
  refuses routing under 22. The fresh install's lockfile shows the direct dependency `circuit-to-svg` (pinned 0.0.450,
  used by `views`, `png`, `schematicPng`) declares `"engines": { "node": "24.x" }` (and jscad-electronics under
  circuit-json-to-gltf the same).
- Impact: on Node 20 or 22, npm prints EBADENGINE warnings for a supported setup, and with `engine-strict` the install
  fails; on a future Node 26 the same. Nobody can tell from the package which Node is really tested (CI runs one).
- Fix: test the drawings on Node 20/22 in CI or raise `engines` to what is tested; say one number in the README.

### F6 (high, reproduced) do35(): a net to `D1.cathode` is wired to the diode's anode pad, so a DO-35 matrix is built with every diode backwards against its own silkscreen and square pad
- Where: packages/pcb/pcb.mjs:142-152 (do35 lists the square cathode pad first) and circuit.mjs:806-807 (portNames: for
  any `simple_diode`, the first pad in order becomes `pin1` with hints `pos`, `anode`, `left`, `1`, the second
  `pin2`/`cathode`, whatever each pad's own `pin` says).
- Repro: scratch/pcb-smooth/do35.mjs: `do35('D1', 0, 0, do35 rules)` and a track `from: ['D1', 'cathode']`. Output:
  `do35 pads as written: [ [ 'cathode', -3.81, 'square' ], [ 'anode', 3.81, 'round' ] ]`
  `track drawn from 'D1.cathode' starts at x = 3.81 (the square cathode pad is at x = -3.81, the anode at 3.81)`
  and the source ports read `[ 'pin1', 'pin1/pos/anode/left/1' ], [ 'pin2', 'pin2/neg/cathode/right/2' ]`.
- Real consumer: examples/thin-picro/projects/thin-picro/objects/macropad.js:78-80 joins each ROW to `D<n>.cathode` and
  each switch to `D<n>.anode`, and draws the band at the body's cathode end (line 69). The board as built joins ROW to
  the round pad; a maker soldering the band to the band mark puts every diode in reversed against the matrix rulecad
  reports (COL2ROW), and nothing warns. The schematic and KiCad export carry the same swap.
- Test gap: pcb/test.mjs:816-826 checks only the pad list of the do35 object (`['cathode', 'anode']`, square first),
  never which pad a net named `cathode` reaches.
- Fix: in portNames, name a diode's pads by their own `pin` (`cathode`/`anode`) when given, falling back to order only
  for footprinter diodes; add a test that renders a do35 and checks the net to `.cathode` ends on the square pad.

### F7 (medium, read + reproduced) The keyboard's SOD-123 diodes have pad 1 as the anode; the usual footprint convention (and an assembler's) is pad 1 = cathode
- Where: pcb.mjs:302 (keyboard diodes `footprint: 'sod123'`), circuit.mjs:807 (pin1 = anode).
- Repro: scratch/pcb-smooth/diode.mjs on a 2x2 keyboard: footprinter's sod123 pads `['1'] at -1.65`, `['2'] at +1.65`;
  D1's ports `pin1 = anode`, `pin2 = cathode`; D1's track `.D1 > .anode to .K1 > .pin1`, so copper pad "1" is the anode.
  KiCad's Diode_SMD:D_SOD-123 and JEDEC/JLCPCB part orientation put the cathode on pad 1.
- Impact: hand soldering by rulecad's own silkscreen bar is right (it sits by pad 2, the cathode). But the BOM lists
  `"1N4148W","D1,...","SOD-123"` and the CPL places D1-D4; a maker who adds LCSC numbers and orders assembly, or
  opens the KiCad export and reads pad 1 as K, gets every diode reversed. tscircuit itself treats pin1 as anode, which
  is the root.
- Fix: map a diode's cathode to pad 1 for SOD/SMA footprints (or name pins explicitly), and test the CPL/KiCad pad 1.

### F8 (medium, reproduced) KiCad-written files put back-side silkscreen text unmirrored
- Where: kicadFiles / kicadFab (pcb.mjs:1504-1513, kicad.mjs:225-249) via circuit-json-to-kicad.
- Repro: scratch/pcb-smooth/kb.mjs (2x2 keyboard, KiCad 10.0.8 installed): checks report
  `KiCad 10.0.8's design-rule check ... no errors (warnings: 1 silk edge clearance, 1 silk over copper, 8 nonmirrored
  text on back layer)`. The tscircuit Gerber writer mirrors bottom text (circuit-json-to-gerber chunk, line 3528
  `shouldMirror = ... element.layer === "bottom"`), so the two fab paths differ.
- Impact: boards whose Gerbers KiCad plots (slots, or rounded pads beside a plane: the thin-picro clone) get back
  labels reading backwards; the check passes it as a warning nobody reads. kicad.mjs's patchKicadPcb could add
  `(justify mirror)` to B.SilkS text.

### F9 (high, reproduced) On a shaped board, a hole that breaks through the edge passes every check
- Where: pcb.mjs:1319 (`edgeHoles = b.outline ? [] : ...`: the break-through test runs only on rectangular boards) and
  :1361-1365 (the shaped-board test checks each pad's or hole's centre point only: `(e.points || [e]).some((q) =>
  !inside(b.outline, q.x, q.y))`). tscircuit's checks don't flag an unplated hole crossing the outline either.
- Repro: scratch/pcb-smooth/edgehole.mjs: `mount('M3', 14.5, 0)` (a 3.4 mm hole whose centre is 0.5 mm inside the
  edge, so 1.2 mm of it is outside) on three 30 mm boards:
  `round board ... []` (no fail, no warn), `rounded rect ... []`, `rect board ... "the board can't be made as drawn:
  1 holes break through the board's edge"`.
- Impact: round and rounded boards are the README's own shapes (`shape.circle`, `shape.rounded`), and a case's screw
  bosses come from these holes; the fab mills a notch where a hole was meant, and rulecad said pass. The same
  centre-only test lets a plated hole's ring or a round pad hang over a curved edge (tscircuit does catch copper to
  edge for pads, so holes are the gap).
- Fix: test every hole (and NPTH) as a circle against the outline: distance from centre to each outline segment >= r
  (+ the fab's edge clearance), on every board shape; add a negative test.

### F10 (high, reproduced) fromKicad -> footprint, the README's "Parts from KiCad" path, crashes on any oval or slotted through-hole pad (a USB-C socket's shell legs)
- Where: pcb.mjs:467-468 (fromKicad gives an oval pad `rect: { w, h }` with no `offset`, and `slot`), :484 (footprint()
  copies `rect` but drops `slot`), circuit.mjs:181 (`p.rect.offset[0]`).
- Repro: scratch/pcb-smooth/kicadin.mjs with KiCad's own library footprints: SOD-123, LQFP-48, SOT-23 and
  SW_Cherry_MX_1.00u_PCB read and render (pad counts match the files). USB_C_Receptacle_GCT_USB4085: fromKicad reads
  20 pads, e.g. `{"pin":"SH",...,"rect":{"w":0.9,"h":2.4},"slot":[0.6,2.1]}`, then render throws
  `TypeError: Cannot read properties of undefined (reading '0') at circuit.mjs:181:82`.
- Also: the JSDoc (pcb.mjs:445-446) says a slot "is drilled round at its narrow width ... and says so"; footprint()
  drops `slot` silently even though circuit.mjs can carry slots (`rect.slot`), and nothing says so.
- Impact: a maker importing the commonest connector footprints (USB-C, barrel jacks, slide switches) hits a bare
  TypeError. The clone path (clone() at pcb.mjs:679) always sets `offset`, which is why tests pass.
- Fix: default `offset` to [0, 0] in circuit.mjs (`p.rect.offset ?? [0, 0]`), pass `slot` through footprint(); add
  a test rendering a KiCad library USB-C footprint.

### F11 (medium, reproduced) fromKicad reads a pad turned by any angle other than a quarter turn as if it were not turned
- Where: pcb.mjs:457: `turn` is true only for 90/270; 45 degrees (or 30, 60) falls through as 0.
- Repro: kicadin.mjs: `(pad "1" smd rect (at 0 0 45) (size 2 1) ...)` -> `[{"pin":"1","smd":true,"x":0,"y":0,"w":2,"h":1}]`.
- Impact: footprints with angled pads (some rotary encoders, 45-degree QFN corner pads, LEDs) get wrong copper with
  no warning; fromKicadPcb handles angles properly (pads keep `angle`, clone() makes polygons) so the two KiCad
  readers disagree. Fix: emit a `points` polygon for non-quarter turns, as clone() does, or refuse with a message.

### F12 (low, reproduced) Bad input mostly gets a plain refusal, but some cases crash or mislead
- Good (hostile.mjs): rotation 45 -> "a part's rotation is 45°: boards take 0, 90, 180 or 270"; missing pin -> "no
  port R1.pin9"; layers 3 -> "a board has 2, 4 or 6 copper layers, not 3"; mount() messages are excellent ("a 1.5 mm
  hole is no wider than M2's 2 mm thread ... M2's clearance hole is 2.4 mm"); a 0.01 mm track built and failed the
  fab check; duplicate part names fail the check.
- Weak: `render({})` builds, then `checks()` dies with `Cannot read properties of undefined (reading 'toFixed')`
  (pcb.mjs:1360, before the "can't be made" test at :1320 can say so); a NaN part position gives tscircuit's
  `pcb_smtpad_0: Illegal Parameters`; `mount('M2', NaN, 0)` says "got null" (shown() JSON-stringifies NaN);
  `header()` without `pins` gives a part with no pads named "undefined-pin header"; `shape.rounded(10, 10, 8)` (radius
  over half the side) returns a self-crossing outline; `thickness: '1.6'` (a string) is accepted; a KiCad 5
  `(module ...)` file passes the first test and then is refused as "the footprint has no pads" (unquoted pad names),
  not "KiCad 6 or later is needed" as fromKicadPcb says.

Addendum to F6: examples/thin-picro/README.md (Macropads section) tells the maker "diodes from each switch to its
row (COL2ROW)" and macropad.js:69 draws the band "beside the body's cathode end"; macropad.js:78 joins ROW to
`D<n>.cathode`, which F6 shows lands on the round (anode-end) pad. Soldered by the band, every diode points from row
to switch, so COL2ROW firmware built from the exported `-matrix.json` reads no keys. This is the kit's own example
board meant to be ordered bare and hand-soldered.

### F13 (medium, read) circuit.mjs and pcb.mjs are dense, duplicated and growing; the earlier review's split was not done
- pcb.mjs is 1,552 lines (1,269 on 6 Nov, when docs/review-2026-11.md:376 already named it for splitting) holding
  keyboard recipe, parts, KiCad clone reading, placement, 3D models, shapes, all checks and fab files. circuit.mjs is
  1,205 lines. Many lines run past 250 characters (e.g. pcb.mjs:1275, 1333, circuit.mjs:165, 183-185).
- Duplication: the "errors keyed by type and ids" helper is pasted four times (circuit.mjs:315, 343, 418, 481);
  point-to-segment distance is written out at least eight times (pcb.mjs:875, 1181, 1197, 1295; circuit.mjs:394, 490,
  684, 1065); union-find at least six (pcb.mjs:879, 980, 1298; circuit.mjs:227, 388, 483; smooth/core.mjs:280;
  kicad.mjs:30); point-in-polygon four times (pcb.mjs:1122, circuit.mjs:72, :1082, smooth/core.mjs:180), while
  @rulecad/smooth already exports segSeg/inside/distance that pcb depends on.
- Cost: every repair stage re-runs tscircuit's whole DRC (viaHoleRepair's via nudge tries up to 64 positions, each a
  full `runAllChecks`, circuit.mjs:464-469); a 2x2 keyboard's `checks()` took 4.6 s here. Bugs like F6 hide in
  one-liners nobody re-reads.
- Small inconsistencies: finish.mjs drops semicolons mid-file (lines 85-88, 118-153, 216-226); sameCircuit's JSDoc
  (pcb.mjs:969-973) lists three parameters for a four-parameter function; an orphan JSDoc for `holes` sits above
  `parts()` (pcb.mjs:1157-1160); the comment "a fab mills them as arcs anyway"
  (pcb.mjs:1098-1099) is wrong: the Gerber outline is the polygon, so a 100 mm circle (32 segments) is milled with
  flats 0.24 mm deep (r(1-cos(pi/32))).
- Fix: split pcb.mjs into keyboard / parts / clone / checks / files modules; one geometry module (reuse smooth's);
  one `newErrors(json, before)` helper.

### F14 (medium, read) Tests: broad and real, but several checks are tested only for passing, and one read-back test can't see a mirror
- pcb/test.mjs: 50 tests (49 passed, 1 skipped for Node 20, 218 s in the earlier run), smooth/test.mjs 10 tests in
  0.2 s. They exercise real boards, KiCad files, clones, planes, castellations, the router; good.
- Gaps found: the fab read-back test compares drill y with `Math.abs(p.y) - Math.abs(h.y)` (test.mjs:149), so a
  drill file mirrored in y against the copper would pass (I parsed the files myself: they agree, scratch parse.mjs);
  no negative test for finish fills (F1), for holes on shaped boards (F9), for a do35 net (F6), for fromKicad ->
  footprint on an oval pad (F10); smooth has no test with missing widths or bad options (F2).

## Assessment

pcb and smooth are ambitious and, where they are exercised, they work: a keyboard built here passed tscircuit's
checks, the JLCPCB checks and KiCad 10's own DRC, and its Gerbers and Excellon files, parsed back independently, had
every one of 48 plated and 17 unplated holes at the right place and size and every front pad flashed. The JLCPCB rule
set matches the capabilities page today. Messages are mostly plain and helpful. The weak points are: the dependency
tree (831 MB, React x8, a git-over-SSH dependency) which will greet every new user; two polarity bugs around diodes
(DO-35 nets wired to the wrong pad, which breaks the kit's own macropad; SOD-123 pad 1 as anode); checks that pass
holes through curved edges; a fill routine in smooth with its clearance test inverted; and import paths (fromKicad ->
footprint) that crash on common connectors. Code is dense, duplicated and hard to review.

## Strengths
- Fab files read back exactly: scratch parse.mjs found 48/48 PTH and 17/17 NPTH holes at the design's place and size,
  all 48 front pads flashed, outline extents equal to the board, Gerber X2 attributes and M02 present.
- Checks measure the board as drawn (tracks, gaps, rings, silkscreen, vias to holes) against a rule set with sources
  and dates; every JLCPCB figure checked (track/gap 0.1, via 0.15/0.25, PTH ring 0.25/0.18, via-to-track 0.2, NPTH
  0.5, silk 0.15/1.0) matches jlcpcb.com/capabilities/pcb-capabilities as fetched 27 Nov 2026.
- KiCad as a second opinion is real: with KiCad installed, checks run kicad-cli DRC, and fab files for hard boards are
  plotted by KiCad only after its DRC passes, with the drill files cross-checked against the design (drillMismatches).
- mount() is a model of input handling: every bad option, thread and hole size refused with the fix in the message.
- smooth's core is careful: never closer than before (30 random tracks: least gap 0.069 -> 0.106 mm), deterministic,
  dependency-free, typed (.d.mts shipped).
- The earlier review's pcb items still hold: the beside-Pico keyboard sweeps 1x1 to 6x2 clean (2x2 built here clean),
  vias/rings/silkscreen are measured.

## References used for formulas and figures
- JLCPCB capabilities page (fetched 27 Nov 2026) for every rule in packages/rules/jlcpcb.json: all match.
- ISO 273 clearance holes: M2 medium 2.4, M2.5 2.9, M3 fine/medium/coarse 3.2/3.4/3.6: mount() returns exactly these.
- Cherry MX PCB-mount datasheet: centre 4.0 mm, pegs 1.7 mm at +-5.08, pins 1.5 mm at (-3.81, 2.54) and (2.54, 5.08),
  pitch 19.05: mx rules match.
- Raspberry Pi Pico datasheet: rows 17.78 mm apart, 2.54 pitch, 21 x 51 mm: pico rules match.
- Closed form for an inscribed 8-segment rounded rectangle (w h - 4 r^2 + 32 * r^2 sin(pi/16) / 2): shape.rounded's
  area 1178.0361 equals it to 4 decimals.
- Circle through three points (fromKicadPcb's arcs): a two-arc 10 mm circle came back with radius 9.99999 to 10.00005.
- Segment-to-segment distance (smooth.segSeg) against brute-force sampling, 2000 random pairs: never above the
  sampled minimum (worst +8.9e-16).
- Corner-fill geometry (finish.mjs:200-202): the notch of two w-wide tracks meeting at theta lies (w/2)/sin(theta/2)
  out on the bisector: standard; correct.
- Solder paste 0.9 per side = 81% area, as the comment says (circuit.mjs:50-52).
- KiCad's Diode_SMD:D_SOD-123 (pad 1 = cathode) for F7.

## Coverage
- Read fully: packages/pcb/pcb.mjs, circuit.mjs, kicad.mjs, README.md, package.json; packages/smooth/core.mjs,
  finish.mjs, smooth.mjs, README.md, test.mjs, package.json; examples/thin-picro/README.md.
- Skimmed: packages/pcb/test.mjs (test list, setup, fab read-back, do35 test); thin-picro macropad.js (diodes,
  nets); smooth .d.mts; the lockfile around the git dependency.
- Not covered: thin-picro module.js (the clone recipe) and a clone build (routing takes ~40 min); KiCad export
  content beyond the DRC result; the schematic drawing's correctness (only that it renders); placement-file
  rotation conventions against JLCPCB's for bottom parts; 4-layer plane pours (relied on the test log); smooth's
  trimLead on adversarial input; Windows paths in kicadCli.
- Scripts: scratch/pcb-smooth/*.mjs.

REPORT COMPLETE
