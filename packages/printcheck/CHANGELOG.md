# Changelog: @rulecad/printcheck

What changed in each release, for someone upgrading a workspace. Releases before this file was started are described
in their pull requests on GitHub.

## 0.11.0: ledges over walls in many pieces, and supports drawn too near

### Changed

- A ledge over a wall whose top edge is drawn in many pieces now warns (`print.ledge`). It passed as a bridge, or was
  given a shorter reach, where it tapered away at both ends, as a curved front over a straight wall does: a 1 mm ledge
  on a 40 mm wall warned with the edge in one piece and passed with it in 24. The reach is now the same however the wall
  and the ledge are cut.
- An underside counts as held on both sides only where a straight line no longer than the printer's `bridge` runs from
  one support to another across it, or in the corner of two walls (below). So a shallow lip held only at two far ends
  now warns as a ledge, and a small half-moon roof or a strap to a round post, which could be called ledges, are
  bridges. A strap to a round post now warns when its sides run further than `bridge`, though its middle does not: 4 mm
  wide, to a 4 mm post 4 mm off, its sides are 6 mm long.
- A shelf across the corner of two walls, its long edge free, warned as a ledge. It is now a bridge when that edge is
  no longer than `bridge`, and still a ledge when it is longer: with a `bridge` of 5 mm and a square corner, 3.5 mm
  along each wall passes and 4 mm warns.
- A support drawn nearer than half a `support_gap` under a part now warns: the two print joined. It passed as a
  breakaway support to snip off. The warning gives the gap drawn; it is `print.breakaway` for a support that is a part
  of its own or built into the part, and `print.pieces` for a separate piece of the part's mesh, which was called loose.
  Between two parts printed together, neither of them a support, it is a note.
- The breakaway tick gives the gap drawn (`values.drawn`, least and most) as well as the printer's, and its words have
  changed to say which is which.

Upgrading: a design that was all ticks can gain a warning. No printed size moves. Slant a ledge's underside in at 45° or
support it; draw a support the full `support_gap` under the part, or join the two into one solid if they should be one.

## 0.10.0: a breakaway support is not a loose piece, and holes are told from cracks by the printer's line; what it does not check, what its levels mean, and every export described; homepage on the docs site; the layer check in named steps; the package ships its CHANGELOG.md; a written stability policy; a Web Worker entry

### Fixed

- A built-in breakaway support (a pad one support gap under a flat underside) is no longer called a loose piece. The
  same report used to pass the support and warn that a piece was 'loose from the main one', which nobody could clear.
  The `print.pieces` pass now says how many such supports there are, in its words and as `supports` in its values. A
  piece that is no support still warns, and so does one nearer than half a support gap to the part over it (a joint
  drawn a hair short).
- A gap in a flat underside is a hole, or a crack the slicer closes over, by the printer's own `line`; it was held
  against 0.42 mm whatever the printer's line. A printer that gives no `line` is still taken to lay 0.42 mm.

Upgrading: nothing to change. A part with a breakaway support in its mesh loses a `print.pieces` warning. On a printer
whose line is not 0.42 mm, an underside with a gap in it nearly as narrow as a line may now read as a bridge where it
read as a ledge, or the other way round. No printed size moves.

- The README says what each level means and which to act on: `fail` (cannot print as it is: off the bed, too big,
  inside out, empty), `warn` (needs supports or care) and `pass` and `info`; a program that stops a print should stop
  on `warn` as well as `fail` (#433).
- The README lists what printcheck does not check: walls thinner than a print line (a 0.3 mm wall passes), parts too
  small to print (a 0.4 mm cube passes), strength, fit and the printer's limits beyond its rule set. It says that a
  part off the bed fails (`print.off-bed`, with the gap in mm), which a new test holds.
- `codes` says what it holds in its JSDoc. Every export now has a sentence of its own on the package's new reference
  page on the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover.

Upgrading: nothing to change; no printed size moves and no finding changes.

- The package now ships its `CHANGELOG.md`. Its `"files"` list left the file out, so the package on npm came without
  it, and someone who installed it could not read what changed between versions. Each release still wrote to it, so
  the whole record is there from this version on.

Upgrading: nothing to change. No code changes, no check passes or fails differently, and no printed size moves.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/printcheck/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- `islands()`, which looks at a part layer by layer, is cut into named steps, with the same answers (#886).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Added

- `@rulecad/printcheck/worker` runs the print check in a Web Worker, so a page stays responsive while it works:
  `printcheckWorker()` gives `check(faces, printer, options)` as a promise of what `check` gives (the faces as a
  list or as a typed array of triangles), and `cancel()` and `close()` to stop the worker.
  The worker's module, `dist/worker.mjs`, is the package and all it imports in one file, made when the package is
  packed, so it loads as published, with no import map (a worker cannot use the page's); from a CDN as well. A
  refusal comes back as an error with its code. It needs Web Workers (a browser, Deno or Bun), not Node.
- `@rulecad/printcheck/codes` lists the worker's codes (`worker.cancelled`, `worker.failed` and the rest) with the rest.
- The package now ships that one built file, `dist/worker.mjs`, beside its sources.

Upgrading: nothing to change; existing imports are as they were. No check passes or fails differently, and no printed
size moves.

## 0.9.0: widest and ledges declare what they take and give; The islands finding says how many layers were cut and how many measured; Finding codes listed with their meaning and fix; shape is meshPieces; triangles(): a JSCAD solid as the triangles check() takes; The types of islands() and the print checks match what they do

### Added

- The `print.islands` finding's values now carry `layers` (how many layers the part was cut into) and `measured` (how
  many of them were measured: a layer drawn the same as the one below is not), the two numbers `islands()` already
  gave. They say how much work the slicing did, so a test can hold the check to its work rather than to a time, which
  a busy machine stretches. Nothing else in the finding moves, and no printed size changes.
- `seams(triangles, eps, work)` takes a third, optional argument: an object whose `looked` it raises by each edge and
  face an open edge was measured against. Left out, `seams()` is as before.

- `@rulecad/printcheck/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

- `triangles(solid)` turns a JSCAD solid (a geom3, from `cuboid`, `union`, `extrudeLinear` and the rest), or a list of
  them, into the triangle list `check()` takes, and that `@rulecad/fit` and `@rulecad/model-link` take: the faces
  JSCAD's own `geom3.toPolygons` gives, with the solid's transforms applied (a mirrored solid stays the right way out),
  each cut into triangles. It reads the solid as plain data, so printcheck still has no dependencies (#431).
- The README shows it, with the kit's printer read from `@rulecad/rules` as plain values, in a block that runs as
  written.

Upgrading: nothing to change; no finding moves.

### Changed

- `shape(triangles)`, a part's pieces and its tips, is now `meshPieces`: @rulecad/pcb's `shape` is its board outlines
  (#490).

Upgrading: `shape` still works for one more release and is the same function; move to `meshPieces`. No finding
changes.

### Fixed

- `widest` was declared to give a number but gives `null` when nothing holds the underside up; it is now declared
  `number | null`. Its `held` (and `ledges`') was declared to take one edge, `[a, b]`, but is called with the two
  points, `held(a, b)`; it is now declared so.

Upgrading: a TypeScript caller of `widest` handles `null`, and a `held` written to the old declaration takes `(a, b)`.
JavaScript callers change nothing. No finding changes.

- `islands()` is typed with its `onLayer` option (its description had been parted from it, so TypeScript rejected
  the option) and with the two things it gives besides the islands: `firstSprawl` (the first layer's outline against
  a circle's of the same area) and `fused` (where two parts stand nearer than `firstGap` on the first layer). Given no
  faces, it now gives those two as well (0 and an empty list), as it does for any other mesh.
- `bounds()` is typed: it takes the faces and gives `{ lo, hi, size }` (its types had said it took anything).
- `PRINT_CHECKS` is typed with each check's `ends` mark (a check that stops the list when it finds anything).
- The package's main module is now checked against its JSDoc (`// @ts-check`) when its types are made, so a type that
  drifts from the code stops the release. The README shows the package used from TypeScript, and that example is
  compiled strictly with the types.

For someone upgrading: no finding changes and no printed size moves.

## 0.8.1: The README's first example runs as written, in a browser or in Node

### Changed

- The README's first example now gives the triangles it checks (a small wedge, standing in for your own) and shows the
  findings that wedge gets, so it runs as pasted; the repository's browser test runs it in headless Chrome. Nothing in
  the package's code changed, and no printed size moves.

## 0.8.0: findings are typed with the kit's one Finding type, its level pass, info, warn or fail; A ledge half a millimetre wide is reported however the surface under it is cut into triangles

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave. The `Finding` type printcheck exports
  is now this one (it already had `info`), and gains `rule` and `between`; the README lists the four levels.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

### Fixed

- `check()` leaves out an underside no wider than a print line anywhere (a step of a slope printed in layers), and it
  read that width at a few points spread over each triangle. On a long, thin triangle those points can all miss the
  widest place by most of a half-millimetre ledge's width: the stepped planets' 0.5 mm ledge read 0.417 mm on the
  lighter gear meshes of @rulecad/gears 0.7, was taken for a step, and went unreported, though it needs support. The
  width is now read to within 0.01 mm however the underside is cut, so the ledge warns on every mesh of it.
- `widest()` reads the widest circle to within 0.01 mm the same way. It read up to about a sixth of a triangle's side
  short before; now it can read a little wider than it did.

Upgrading: a design with a ledge just over a print line wide that used to pass may now warn `print.ledge` (or give a
bridge or mid-air finding for such an underside). The stepped planets of the kit's arm and leg examples warn again, as
they did before gears 0.7. Nothing printed moves.

## 0.7.0: The print checks run as an ordered list of small checks, each of which can be run alone

### Changed

- `check()` now runs its checks one after another from a list, each a small function that reads one shared, read-only
  account of the model (its faces, undersides, layers) and returns its findings. What it says is unchanged: every
  finding of every model in printcheck's own tests comes back in the same order, with the same level, code, words,
  numbers and place (a test holds them all).

### Added

- New, for anyone who wants to run or test one check on its own: `PRINT_CHECKS` (the checks, in the order `check()`
  runs them), `PART_CHECKS` (those run on each part printed), `printContext(model, printer, options)` (the account the
  checks read) and `notedTicks(findings)` (the last step, which turns a tick another finding contradicts into a note).
  These are new public names of the package. The two lists are frozen, as `check()` runs them for everything that
  imports printcheck, and `printContext` refuses a printer it can't read, with the same words as `check()`.

Upgrading: nothing to change. No finding, and no printed size, moves.

## 0.6.0: Repeated layers skipped at every height

### Fixed

- A part whose pixel rows fell on its layers (a part about 200 mm across, sliced at 0.2 mm) was measured layer by layer
  where its section did not change: the two faces that share an edge cut it at points a rounding apart, so a row of
  pixels came and went from one layer to the next and no layer read as the same as the one below. A 200 mm cube took
  29 to 44 s against 4.8 s for a 199 mm one. Each edge is now cut from its lower end, the same point for both faces,
  and the 200 mm cube measures one layer, as the 199 mm one does.

### Changed

- The layers are drawn into buffers kept from layer to layer, filled a run at a time and compared four pixels at a
  time: the 199 mm and 200 mm cubes now check in about 1.2 s.

### Added

- `islands()` returns `measured`, how many of its layers it measured (the rest were drawn the same as the one below).

For someone upgrading: no finding changes, and no printed size moves; tall and large parts check faster.

## 0.5.0: open-edge test fast on open meshes; supports are judged by the area they cover, short steep overhangs warn, and faces turned inside out are named

### Fixed

- The closed-solid test (`seams()`, behind `print.closed`) compared every open edge with every other edge, and with
  every triangle, so a mesh with holes or many T-junctions took minutes: a 40,000-triangle block with 1,224 open edges
  took three minutes, and large parts from booleans stalled `cad check`. Each open edge is now measured only against
  the edges and faces near it, found in a grid: that block takes about a second. The counts of gaps, T-junctions and
  hairline seams are the same as before.

For someone upgrading: nothing to do. No finding changes and no printed size moves; checks of open or boolean-heavy
meshes finish in seconds.

- A flat underside was counted as resting on a breakaway support whenever the middle of each of its triangles lay over
  one, so a 40 mm slab on a 14 mm pad passed. Now only the area over the support's top is held; the rest is judged as
  a ledge, a bridge or an underside in mid-air, wherever on the underside it lies (a gap between two supports as much
  as a rim round one). The `print.breakaway` tick gives the area covered, and supports that lie over each other hold
  their footprint once.
- A part on a breakaway support one layer below was also called an island (`print.islands`): the gap sliced to an empty
  layer. The layer over the gap is now held by what lies the gap below it. The same holds where the support is a part
  of its own (`parts`, `role: 'support'`, as `cad` passes a design's support part): each part is sliced alone, and a
  region that starts on an underside resting on another part's top is no longer an island.
- Steep overhangs shorter than about 1.2 mm passed: a collar leaning 75° over 1.15 mm, and the flanks of a Tr8x2
  thread with the standard's flanks, which `threadModel` itself warns about. The sliced overhang now takes the print
  line's grace once over two layers, and these warn (`print.overhang.sliced`). A lean only just past that still
  passes (the README says where the line is): metric threads on the standard's 60° flanks do, as before.
- One face turned inside out was reported as holes in the surface. `print.closed` now says how many faces are turned
  inside out, and those faces are left out of the overhang and underside checks (a top face turned read as a ledge
  in the air). The overhang's range of heights now runs from each face's lowest point to its highest.

### Added

- `bed` may be three numbers, width, depth and height (`[250, 210, 220]`), for a printer whose build volume is not a
  cube. One number works as before; a list of any other length is refused. A part too big as it lies that would fit
  turned a quarter turn on the bed is told so (`values.turned`).
- `flipped(triangles)`, the faces turned inside out, and `flipped` in what `seams()` returns. `islands()` takes
  `support_gap`.

For someone upgrading: no printed size moves. Designs that passed may now warn of short steep overhangs (trapezoidal
threads above all, on standard flanks) and of supports that do not cover the whole underside. A design whose part
rests on a support part no longer warns of an island there. `cad`'s printer rule sets still give the bed as one
number.

## 0.4.1: slivers a boolean leaves no longer turn a bridge into a ledge, or into a tip in mid-air

### Fixed

- A flat roof held along both long sides was called a ledge (`print.ledge`) or said to start in mid-air
  (`print.mid-air`) when a boolean had cut the top of one side's 45° slope into a sliver dipping less than half a layer
  under the roof, or left a sliver thinner than a hairline (0.01 mm) along the roof's edge, as it does where a screw's
  hole runs up through a nut slot's roof. Such a slope now holds the edge it meets, and an edge is matched to the wall
  under it within a hairline.
- A sliver triangle thinner than a hairline hanging from a face, which a boolean leaves where a cone breaks out of a
  face, was called a tip starting in mid-air (`print.island`). Slivers are now left out of that check.

For someone upgrading: no printed size moves. Some designs that warned of a ledge, mid-air underside or tip now pass.

## 0.4.0: an unused total removed; needs Node 22.13 or later, the version the kit is tested on; printcheck finds overhangs beside bridges, and ring-shaped ceilings round holes

### Changed

- A total of downward-facing area the check added up and never used is gone. No printed size moves, and nothing a
  design or a check does changes.

- @rulecad/printcheck now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package,
  and the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

### Fixed

- The sliced overhang no longer takes the area of every flat underside in the part off the whole part's overhang. It
  leaves out only the layer just over each flat underside that the bridge and ledge checks judge, there and nowhere
  else, so a part with bridged slots or pockets no longer hides a 60° overhang elsewhere (#382).
- A hole in a flat underside whose edge nothing holds, such as a counterbore opening on the bed, is now a ledge as
  wide as the ring round the hole. It passed as a bridge measured across the hole (an M3 or M5 seat passed; a
  14.4 mm seat over a 9.1 mm hole was called a 5.3 mm bridge). An underside that is a bridge taken whole, its hole
  filled in (a nut slot's roof with the screw's hole up through it), is still a bridge as wide as it is. So is a
  counterbore opening on the bed whose seat is no wider than the printer's bridge (a 4.8 mm seat at 5 mm): it passes
  as a bridge as wide as the seat.
- The faces of an underside are joined into one underside across a sliver face a hairline thin, which a boolean leaves
  and the check sets aside. A ring round a hole made with 64 sides was cut into pieces there, each measured as a
  ledge reaching further than the ring, or as a bridge.
- No overhang tick sits above a finding that says the part needs support. The two overhang checks say what they
  measure ("no sloped overhangs past 45°; flat undersides are checked on their own"), and when a ledge, a bridge too
  wide, an underside or island in mid-air is found, their tick becomes a note (`info`) that says so. The faces'
  tick also becomes a note when the sliced layers lie out past the limit (a staircase of treads each narrower than a
  line has no sloped face, but leans as a slope does).
- A hole or wall that ends exactly at a layer's middle (9.1 mm at 0.2 mm layers) is now in that layer: the slicing
  left it out, drew the layer with the hole filled in, and counted a false overhang there, which the old sum of flat
  undersides used to hide.
- When a part is sliced, the face-by-face figure ("… mm² of facets lean past 45°; sliced, the layers decide") is a
  note (`info`), not a pass.

Upgrading: parts with bridged slots or pockets and an overhang elsewhere, and plates with a counterbore or a stepped
hole opening on the bed, now warn where they passed (`print.overhang.sliced`, `print.ledge`). A pilot recess round a
shaft hole opening on the bed is now a ledge of the ring's width, not a bridge across the hole. `widest()` and
`ledges()` take the printer's bridge as a fourth argument (5 mm unless given). A program that reads `print.overhang`
or `print.overhang.sliced` at level `pass` should allow `info` too. No printed size moves.

## 0.3.3: gaps and bridges in a print-in-place part (#162)

### Changed

- `check` with many parts is far faster: whether a face rests on another part is found from the faces filed on a 2 mm
  grid across the bed, not from every face of every part. A gearbox printed in place (six parts, about 340,000 faces)
  went from over ten minutes to 44 s. Every finding is the same (#162).
