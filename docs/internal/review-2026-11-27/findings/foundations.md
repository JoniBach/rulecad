# rulecad review: foundation libraries (variables, versions, fit, keyboard-layout, printcheck, shapes)

Progress: finished. All six packages read in full and exercised. Scratch scripts: scratch/foundations/
(v1, lint1, ver1, fit1, fit2, pc1-pc6, sh1-sh3, kb1, ref1, ts/a.mts).


## Assessment

These six packages are the oldest and most reused in the kit, and on the whole they are good: small (115 to 570 lines
each), dependency-free apart from JSCAD as a peer, and written with real care for the person reading an error. The
expression grammar is parsed once to a tree and never evaluated as code; names are looked up as own properties only,
and no probe of mine polluted a prototype. Errors carry codes and the JSON path to fix. The geometry in shapes checks
out exactly against closed forms (teardrop ridge at r√2 = 3.5355, roofs at 45.00°, countersink 90°, M3 nut corners
6.3509, the 608 seat 22.05/18.55 by hand), and fit's point-to-triangle matches a brute-force grid to 0.0002 mm.
printcheck handles a 300,000-triangle clean mesh in 7.5 s unsliced and 11 s sliced at 430 MB, which is fine.

What holds them back is the gap between what the checks promise and what they catch in cases the tests never built:
fit misses overlaps whose faces are coplanar (two parts of one height on one plane), and cad's default JSCAD path then
throws the true overlap away (F1); printcheck's sliced overhang can be cancelled by bridges elsewhere (F8) and a
support under the centroid of a big face hides a ledge (F12); versions calls a moved screw post or a changed rule a
patch (F3). Each is a check passing what it should fail. Behind them: a quadratic seams() (F10), types that reject
README code (F13), and enclosure helpers whose bad-input handling is weaker than the features beside them (F14).
printcheck.mjs (34 lines over 200 characters, one of 609) and seats.mjs are dense enough to slow review; features.mjs
and seats.mjs carry copies of `along`, `tear` and `UP`, and printcheck and fit each carry Ericson's point-triangle.

## Strengths
- Expressions are a real grammar (one parse tree shared by evaluate and unitsOf), with precedence, unary minus, lists in min/max and range ends all behaving as documented (v1.mjs).
- Prototype safety is deliberate and tested: `constructor`, `toString`, `__proto__` as names, sets and calls are all handled (variables.mjs:178-180; test.mjs:100-113).
- Errors are plain and coded with a fix path (`var.unknown`, `set.range` with `variables.k.tweak`); the printer validation in check() names the missing field and shows an example.
- Geometry formulas verified exactly against closed forms (ref1.mjs); seats and shaft bores read their fits from one table (SHAFT_FITS) with kind and source.
- fit's edge-to-edge measurement, grid sized to the triangles and nearest-first ordering (the 6 Nov fixes) hold: crossed bars 0.1 mm, pin in hole 0.0499 against an exact 0.05.
- printcheck covers far more than slicer previews do (ledges, first-layer fusing, icicle tips, sprawl), says each finding once per height, and runs a 300k-triangle clean mesh in seconds.
- shapes.cut keeps volume and seams identical to subtract on every case tried, at half the time on a keycap legend.

## Findings (added as found; severity order fixed at the end)

### F1 (high, reproduced) fit: two solids that overlap with coplanar faces are reported as touching (gap 0, no overlap), and cad's JSCAD-engine overlap check then throws the real overlap volume away
- Where: packages/fit/fit.mjs:174-195 (overlap: `crossing` ignores edges whose ends lie on faces or that lie in a face's plane; `within` only tests corners strictly inside the other's bounding box); used by packages/cad/lib/assembly.mjs:771.
- Repro: scratch/foundations/fit1.mjs and fit2.mjs.
  - `closestAt(box([0,0,0],[10,10,10]), box([5,0,0],[15,10,10]))` -> `{gap:0, at:[10,10,0]}` with no `overlap` (half the volume shared).
  - Identical boxes, a full-width slab inside a box, identical JSCAD cylinders: all `gap 0`, no overlap.
  - Through cad: `overlap(a, b)` from packages/cad/lib/assembly.mjs with the default JSCAD engine: two 10 mm cubes standing on the same plane, offset 5 mm in x and y (250 mm³ shared) -> 0; identical -> 0; half overlap along x -> 0. Control (offset in x, y and z) -> 125.
- Why: every edge of one box either lies in a face plane of the other (det 0 or u at an end), and every corner sits on the other's bounding box, so neither test fires. Two parts of the same height standing on the same plane are the common case in an assembly.
- Impact: an assembly fit with a range that includes 0 (touching allowed) passes two parts that interpenetrate; duplicated parts at one spot are never flagged. Only the Manifold engine avoids it (it does not consult overlapAt).
- Fix: also test a point strictly inside each face (face centroid nudged inward along -normal) with `inside()`, or test edge midpoints; or, when JSCAD's intersect gives a volume, trust it unless the faces are within HAIRLINE (the reason the check was added). Add tests with coplanar overlaps.

### F2 (medium, reproduced) fit: overlap search grids huge triangles at a fixed 2 mm cell, so a long flat panel takes seconds
- Where: packages/fit/fit.mjs:177 (`grid(T, 2)`).
- Repro: `closestAt(box([0,0,0],[2000,2000,3]), box([1000,1000,-1],[1010,1010,10]))` took 4201 ms (gap above it: 21 ms). Each 2 m triangle is filed in ~1,000,000 cells.
- Impact: frames (aluminium structures of metres) and bed-sized plates made of few big triangles are slow to check; memory grows with area/4 mm².
- Fix: use `cellFor(T)` as `probe` does, or cap cells per triangle and fall back to a list.

### F3 (high, reproduced) versions: changes that move a fitted dimension are classified as patches
- Where: packages/versions/versions.mjs:58-83.
- Repro (scratch/foundations/ver1.mjs):
  - a rule read by the design's code (`v.mx.slot`, the usual way designs read rules) 4.1 -> 4.3: `patch` ("rule mx.slot 4.1 → 4.3").
  - a non-interface clearance next to an interface nominal (`stem` 4 interface, `clearance` 0.2 -> 0.05; the slot printed is stem + clearance): `patch`.
  - an interface variable's tweak range narrowed 3..6 -> 4..5 (old settings no longer allowed): `patch`; widened: also `patch` (the README calls a new range minor).
  - a rule set dropped from `uses` with variables unchanged: `kind: null`, no reason at all.
- Real case: examples/bench/projects/leg/objects/bridge.json marks only `thick` as interface; the screw-post radius `post_r` (where it bolts to its mates) and the bearing pocket (bore/outer, and `x1c.press`/`hole_comp` read in code through `printer: v.x1c`) are not, so moving the screw posts is a patch.
- Impact: a maker bumps 1.2.3 -> 1.2.4 and old mating prints no longer fit; the package's one promise ("major: an earlier print may no longer fit") is only as good as the author's interface marks, and nothing warns.
- Fix: treat changed rules whose names the code reads (lint can list `v.<set>.<rule>` reads) as unknown-impact and say so; treat interface tweak narrowing as major and widening as minor; report removed rules and changed `uses`; consider warning when a non-interface variable feeds the same code expression as an interface one.

### F4 (medium, reproduced) variables: a typo in a unitless rule expression silently becomes text, then surfaces as "is not a finite number"
- Where: packages/variables/variables.mjs:240.
- Repro: rule set `{ line: {value:0.42, unit:'mm'}, wall: {value:'lnie * 3'} }` (the README's own example shape, wall has no unit): `values.printer.wall` -> the string "lnie * 3", no error; a variable `printer.wall * 2` -> `var.expression: "w" = "printer.wall * 2": is not a finite number` with no hint that printer.wall is text or why.
- Impact: a design reading v.printer.wall gets a string; JSCAD then makes NaN geometry or a confusing error. 973 rules in packages/rules hold strings without a unit, so the text fallback is load-bearing; it needs to be narrower.
- Fix: fall back to text only when the string doesn't tokenise as an expression (contains words separated by spaces with no operators, etc.), or when the referenced names don't exist *and* the string has no operator; otherwise raise `var.unknown` with the path. In evaluate, when a looked-up value is a string, throw `"printer.wall" is text ("lnie * 3"), not a number`.

### F5 (medium, reproduced) variables: lint misses every number after a regex literal holding a quote or `/*`
- Where: packages/variables/variables.mjs:361-400 (no regex-literal state).
- Repro (scratch/foundations/lint1.mjs): `const re = /'/; const a = 45; const b = 7` -> `[]` (45 and 7 missed); `const r = /a\/*b/; const c = 6;` -> `[]`; `/\d{3}/` -> flags 3 (false positive).
- Impact: lint is the check behind "every measurement is a variable"; a design with such a regex passes it silently. Rare in CAD code, hence medium.
- Fix: treat `/` as a regex start after an operator, `(`, `,`, `=`, `:`, `[`, `!`, `&`, `|`, `?`, `{`, `}`, `;`, keyword `return`/`typeof`, or line start; skip to the closing unescaped `/` outside a class.

### F6 (low, reproduced) variables: pathological expressions overflow the stack instead of a coded error
- Repro: `evaluate('('.repeat(20000)+'1'+')'.repeat(20000))`, a 200,000-term `1+1+...`, or 20,000 unary minuses -> `RangeError: Maximum call stack size exceeded` (resolve wraps it as var.expression with that text).
- Fix: cap expression length (say 10,000 characters) and nesting depth with a coded `var.too-long`.

### F7 (low, reproduced) variables: small coercions and silent drops
- `set: { h: '' }` resolves h to 0 (tweak min 0); `true` -> 1; `' 0x5 '` -> 5 (Number() coercion), variables.mjs:195.
- a variable named `__proto__` is resolved but missing from `values` (assignment to `values.__proto__` is ignored); no prototype pollution was possible in any probe (`({}).x` stayed undefined with a set named `__proto__`).
- `sind(30, 99)` ignores the extra argument; `round(x, 0)` reports "is not a finite number" rather than "step is 0".
- unit check: only 17 unit names count (variables.mjs:112); MPa, N m, mm⁴, kg/m are opaque or ignored, so `MPa + mm` passes (rules use MPa 123 times, N m 28).

### F8 (high, reproduced) printcheck: the sliced overhang check subtracts every flat underside's face area from the whole part's layer overhang, so bridges elsewhere hide a real overhang
- Where: packages/printcheck/printcheck.mjs:237 (`out = Math.max(0, sliced.overhang - flatArea)`, flatArea over all flatDown faces, including held/breakaway and near-bed ones).
- Repro (scratch/foundations/pc2.mjs): a 10 mm tall wedge whose underside leans 60° from vertical, alone: `warn print.overhang.sliced: 287 mm² of layers lie out past ...`. The same wedge joined (one piece, checked) to a ribbed block with fifteen 2 mm bridged slots: `pass print.overhang.sliced: every layer lies within 45°`. The face-by-face check above it is then also a pass ("sliced, the layers decide"), so nothing in the report mentions the 60° overhang.
- Why: a bridge's face area (here 15 x 72 mm²) is larger than what its layers add to `sliced.overhang` (pixels near the walls are held), and the surplus is taken off unrelated overhang.
- Fix: subtract per pixel, not per area: mask out the pixels lying over flat undersides (rasterise flatDown faces per layer) before counting unheld pixels, or subtract each underside's own sliced contribution, never more.

### F9 (medium, reproduced) printcheck: a breakaway support passes and the same model warns of an island in the next breath
- Repro: a 20x20 slab 0.2 mm above a 20x20 support block (layer 0.2, support_gap 0.2): `pass print.breakaway: 400 mm² rests on a breakaway support (0.2 mm gap)` and `warn print.islands: an island when sliced: 398 mm² at z 10.3`.
- Why: a one-layer gap slices to an empty layer, so the slab's first layer has nothing below (printcheck.mjs:491-529 does not know about breakaway gaps).
- Impact: contradictory guidance; an agent told to clear warnings will remove the support it was told to add.
- Fix: in islands(), treat the layer two below as `below` when the layer below is empty and the gap is within support_gap.

### F10 (medium, reproduced) printcheck: seams() is quadratic in open edges, so check() on a large boolean result takes minutes
- Where: packages/printcheck/printcheck.mjs:352-363 (`segs.filter` over every segment, and `hairline` over every triangle, for each unmatched edge).
- Repro (pc4.mjs, pc5.mjs): a clean 302,496-triangle mesh: check unsliced 7.5 s, sliced 11 s, 430 MB (good). But seams on JSCAD's subtract of 144 holes from a plate (28,895 triangles, 1,886 T-junction edges): 29.2 s, longer than the boolean (23.5 s); 58,501 triangles with 59 missing: 33 s; 302,496 with 303 missing: not done after 150 s.
- Fix: index segments by the line they lie on (direction + offset hashed) or by a grid cell, and triangles by a grid, as fit already does.

### F11 (low, reproduced) printcheck: smaller message and model faults
- One triangle flipped in a cube: `warn print.closed: 6 edges with nothing on the other side: holes in the surface (slicers may repair them)`; it is a flipped face, not a hole (printcheck.mjs:248).
- The facet overhang text gives `z 0 to 0 mm` for a face from z 0 to 10 (zs collects only each face's lowest z, printcheck.mjs:124).
- `bed` is one number for x, y and z (printcheck.mjs:96): a printer with a 250 x 210 x 220 volume cannot be described; a 240 x 215 part passes "bed 250".
- `slice` is accepted but missing from check()'s JSDoc options (printcheck.mjs:53); the generated .d.mts follows.
- Most failures are `warn` (bridges, mid-air, ledges, islands, holes); only bed, off-bed, base, inside-out and empty are `fail`.

### F12 (high, reproduced) printcheck: a flat underside counts as wholly on a breakaway support if each face's centroid is over a support top
- Where: packages/printcheck/printcheck.mjs:147 (`inside(centroid(d.p), u.p)`).
- Repro (scratch/foundations/pc6.mjs): a 40x40 mm slab (bottom = 2 triangles) 0.2 mm above a 14x14 mm pad: `pass print.breakaway: 1600 mm² rests on a breakaway support`, and no ledge or mid-air finding, although 13 mm of slab overhangs the pad on every side. With a 3x3 pad (centroids off it): `warn print.ledge ... 26.2 mm`. Only the island warning of F9 happens to flag it; fixing F9 alone would turn this into a clean pass.
- Impact: whether a ledge is reported depends on how the CAD kernel triangulated the face (a union that splits the face in many triangles gets it right, a plain export of two triangles does not).
- Fix: clip each underside against the support tops (or sample points as spans() does) and send the unsupported remainder to the bridge/ledge checks.

### F13 (medium, reproduced) the shipped TypeScript types reject documented usage and omit returned fields
- Repro: scratch/foundations/ts/a.mts with `tsc --strict --skipLibCheck`:
  - `check(t, printer, { slice: false })` (README, printcheck) -> TS2353 'slice' does not exist (printcheck.mjs:53 JSDoc lacks it).
  - `closestAt(a, b).overlap` -> TS2339 (fit.mjs:98 JSDoc lacks `overlap`).
  - `resolve(o).units` -> TS2339 (variables.mjs:175 JSDoc lacks `units`; cad reads it).
- Also: `shape()`'s JSDoc block sits above `islands()` (printcheck.mjs:368-391), so `shape` is typed `any` and `islands(polys: any)` lists a `fused.region` field the code deletes; `bounds(polys: any)` (its JSDoc is cut off from the function by typedefs, printcheck.mjs:26-40); `widest`'s `held` is typed `(edge: [Point, Point])` but called `held(a, b)` and it can return null though typed `number`; variables' `fmt` JSDoc is orphaned at variables.mjs:278-279.
- Impact: the JavaScript developer who wants one library and uses an editor with types meets errors on README code.
- Fix: a types smoke test (tsc over each README's code blocks) in CI; move the stray blocks.

### F14 (medium, reproduced) shapes: the enclosure helpers still fail with JSCAD internals or the wrong name on missing or bad sizes (the 6 Nov review marked this Fixed)
- Repro (scratch/foundations/sh3.mjs): `shell({... no wall})` -> `outline: NaN × NaN mm is not a shape`; `lid({... no ring})` -> same; `vents({count: 0})` -> `wrong number of arguments`; `gabled([5,0],...)` -> `size values must be positive`; `crushRibs({z:[5,3]})` -> `height must be greater then zero`; `nutPocket({hole: 8 > flats 5.5, into:'+z'})` -> same JSCAD text; `crushRibs({radius:0.5, protrude:2})` -> a rib standing 1.5 mm off the wall (a loose piece) with no error; `countersink({hole:6, head:3})` -> a shape, no error; `slab({bottom:-3})` -> a 26 mm slab from a 20 mm request; `wallOpening({bridge:0})` -> a flat 12 mm bridge, silently.
- The features (countersink, teardropHole, nutPocket sizes) and seats do refuse non-sizes by name, with good messages; it is the enclosure family and cross-checks between sizes that are missing.
- Fix: the `sizes()` helper on every enclosure entry point, plus the relational checks (head > hole, protrude <= radius, z ascending, hole < flats, bottom/top >= 0).

### F15 (low, reproduced) shapes.text: prototype names draw nothing, numbers crash, and the README's "a capital is height tall" is the centreline
- `text({text:'toString'})` and `text({text:'constructor'})` return an empty shape with no error (shapes.mjs:32 and :42 use `in ARROWS`, which sees Object.prototype). Use `Object.hasOwn`.
- `text({text: 5})` -> `input.split is not a function` (a numeric legend from a choice variable).
- 'H' at height 3.5, stroke 0.84 measures 4.34 mm tall: the test says "the height, plus a stroke", the README says "a capital is height tall". Say "height between stroke centres; the printed letter is height + stroke".

### F16 (low, reproduced) shapes.dovetail: the clearance on the sliding flanks is 0.71 x gap, and the rail profile has a repeated corner
- dovetail({base:6, height:1.6}) points: (-3,0),(3,0),(3,0),(4.6,1.6),(-4.6,1.6): the corner (3,0) twice (enclosure.mjs:64). With gap 0.4 the slot flank is the line x - y = 3.4 against the rail's x - y = 3: normal clearance 0.4/√2 = 0.28 mm, though the README says "gap wider each side". The test (shapes/test.mjs:38-44) checks only the width. The slot also reaches a fixed 1 mm below y = 0 (a number in a package that says it holds none).
- Fix: offset the flanks by gap along their normal (horizontal offset gap·√2), or document that gap is horizontal; drop the duplicate point.

### F17 (low, reproduced) keyboard-layout: unchecked key widths and KLE details
- A width written as a string, `["Tab", "1.5"]`, concatenates: x of the next keys becomes "-0.75551.50.5" (keyboard-layout.mjs:38-39). Widths 0 and negative are accepted. `width({rows: []})` is -Infinity.
- fromKLE: decals (`{d:true}`) and ghost keys become real keys with no note (a phantom switch hole in a plate); a legend containing ", word:" breaks the unquoted-key rewrite (`[{w:1.5},"x, y: z"]` -> "this isn't keyboard-layout-editor data"); HTML legends come across verbatim as labels.
- Row-level `u` is ignored for string keys (`{u: 2, keys: ['A']}` gives u 1), though the README says row properties apply to every key.

### F18 (low, read) fit README describes the old algorithm
- packages/fit/README.md:14 says it "measures from each mesh's corners and edge midpoints to the other's faces"; since 0.3.1 it measures corners to faces and edges to edges (fit.mjs:106-131). The README does not mention `inside()` or `distanceToFace`, both exported and used by cad.

### F19 (medium, read) tests: thin where the bugs are
- fit/test.mjs has no coplanar overlap (F1) and no large-triangle case (F2).
- versions/test.mjs (6 tests) has no case for interface tweak narrowing, a removed rule, a changed `uses`, or a rule read in code (F3).
- printcheck/test.mjs tests breakaway only with a support centred under a small slab (pass) and never combines an overhang with bridges (F8, F12); no T-junction-heavy timing (F10).
- variables/test.mjs never feeds a typo to a unitless rule (F4) or a regex literal to lint (F5).
- keyboard-layout/test.mjs has no invalid-input test.
- Good: every package has negative tests for its own error messages, and several pins carry their derivation (8000 - 64 mm³, '95 - 81', 'Bambu Lab PAHT-CF 88 ± 7 MPa').


## References used for the formulas
- Point-triangle distance (fit.mjs:10, printcheck.mjs:317): Ericson, Real-Time Collision Detection 5.1.5, checked against a 0.025 mm brute-force grid (max difference 0.0002 mm over 60 random points).
- Segment-segment closest points (fit.mjs:150): Ericson 5.1.9; crossed bars 0.1 mm apart at mid-span measured 0.1 (repo test, still passing).
- Möller-Trumbore ray-triangle (fit.mjs:226) and even-odd ray parity for inside(): standard; inside() tests pass, and the failure in F1 is in overlap(), not inside().
- Signed volume by the divergence theorem (printcheck.mjs:103, shape()): a 128-segment cylinder r5 h10 gives 785.083 = the exact prism (½·n·r²·sin(2π/n)·h).
- Teardrop: the tangent from a point r√2 from a circle's centre meets it at 45°: ridge height 3.5355 for d 5, roof faces at 45.00°.
- Countersink 90° included angle (ISO 10642 heads): faces at 45.06° from the axis on 48 segments.
- Hex across corners = s / cos 30°: 5.5 -> 6.3509 measured (ISO 4032 M3 s = 5.5).
- Bearing seat: 608 (22 mm OD, ISO 15) with hole_comp 0.1 and press 0.05: 22.05, relief 22.05 - 2·(7/4) = 18.55, by hand and by seatSize.
- First-layer sprawl (printcheck.mjs:470): a disc gives 1.272 = 4/π, a square 1.128 = 2/√π, against the comment's "1 for a disc" (pixel outlines are Manhattan); harmless at the threshold of 8, but the comment is wrong.
- 45° wall-opening roof: (width - bridge)/2 rise over the same run, faces at 45.00°.

## Spot-checks of the 6 Nov review's "Fixed"
- Inverted winding: holds (`print.inside-out: fail`, nothing else said).
- fit, intersecting parts: holds for a peg through a plate and a cube inside a cube; does not hold for coplanar overlaps (F1).
- shapes, bad sizes refused: holds for features and seats, not for the enclosure helpers (F14).
- versions, bump('1.2.3','Major'): holds (throws).

## Coverage
- Read fully: variables.mjs, versions.mjs, fit.mjs, keyboard-layout.mjs, printcheck.mjs, shapes.mjs, ops.mjs, optimised.mjs, enclosure.mjs, features.mjs, seats.mjs; all six READMEs; tests of variables, versions, fit, keyboard-layout.
- Skimmed: printcheck/test.mjs and shapes/test.mjs (by test name and assertion lines); the generated .d.mts files (by the exports checked); CHANGELOGs not read.
- Not covered: optimisedOutline/optimisedSolid against real topopt output; ops('manifold') on large meshes; checkRuleSet against the whole rules package (other reviewers own rules); fromKLE against a full real KLE export; browser behaviour.

REPORT COMPLETE
