# Changelog: @rulecad/topopt

What changed in each release, for someone upgrading.

## 0.13.1: follows @rulecad/fea 0.11.0

### Changed

- Takes @rulecad/fea 0.11.0.

## 0.13.0: a mechanism in pieces is never within its limit, and says which cells join it; the README follows the newest edition of PLA's data sheet

### Changed

- **`stress.within` is false for a mechanism with any piece loose as drawn.** Its cells can hold together by the corners
  they share while the outline drawn from them comes apart, or an arm can hang loose on a support of its own. Such a
  result could say `within: true`, and a program that read only that took it as good. On 1 mm cells the README's robust
  inverter was one: 13 runs of 13 were in pieces, and five of them said they were within their limit. The layouts,
  forces and travels are as they were (#1082).
- **A flat mechanism with `robust: true` and a stress or strain limit may be optimised twice.** Where holding the limit
  leaves it in pieces, on cells of a third of its filter's radius or less, it is optimised again without holding the
  limit, and that layout is given if it is joined. `stress.runs` is then 2, `stress.held` is null, and `result.warnings`
  says so. If it is in pieces too, the warning says so, and that a looser limit will not help. The limit
  still decides the force. Such a run takes about half as long again, and gives a part where there was no force at all.
  Its result is a different layout, so a part made from one comes out new (#1082).
- **More mechanisms are said to barely move.** `mechanism.barelyMoves`, and its warning, now stand for an output that
  travels less than 4 times as far as the run's first step moved it. It was less than the first step's travel, so a
  mechanism that moved 0.071 mm for the first step's 0.051 was not warned of (#1004).

Upgrading: if you read `stress.within` of a mechanism, read `mechanism.joined` too, and where it is false run the
problem again with the `cell` that `mechanism.finer` gives. Cut out what `mechanism.loose` lists. If you printed a
robust mechanism from 1 mm cells, look at it for loose pieces.

- The README says which edition of PLA's data sheet one of its examples was worked out with: V2.0, at 2,680 MPa
  (#1101).

Upgrading: nothing to change, and no printed size moves.

### Added

- `mechanism.joined`, with a limit or without: false when a part made from the result would not hold together. `apart`,
  `corners` or `outline` then say what is wrong, `mechanism.finer` gives the cell size to try (mm), and a warning says it
  in words. So a mechanism with no limit can now have a warning where it had none.
- `mechanism.loose`: every piece of the drawn shape that the push is not joined to, with its size, place and whether it
  holds a support. One that holds a support, or is as large as a bar the filter's radius wide and four times as long,
  makes `joined` false. A smaller one is a chip: a warning gives its place, so that you can cut it out. `stress.drawn`
  has the same list.
- The README's "A mechanism in one piece": what was tried to join a robust mechanism, and what each gave. On cells of a
  third of the filter's radius, all of 18 runs were joined, 10 of them with chips of 1 to 4.5 mm² to cut out.

### Printed sizes that moved

- None for a mechanism without `robust`, or for any part that is not a mechanism. A flat robust mechanism that its limit
  left in pieces on fine cells is a new layout; every other robust one is as it was.

## 0.12.0: a mechanism's force and travel to its limit rest on its surface stress

### Changed

- **The force reported for a mechanism falls, often by several times.** For a mechanism with a stress or strain limit,
  `result.stress.force` (the push that takes it to the limit) and `result.stress.travel` (how far its output moves then)
  are worked out from the larger of two readings: the peak at the cells' centres (`peak`), and the peak at the surface
  of the part as drawn (`drawn.judged`, which `cad check` judges a part by). They rested on the centres alone, which read
  low in a thin bar that bends. The README's inverter with `robust: true` at a strain limit of 0.3% was given 9.66 N and
  2.42 mm. It is now given 1.85 N and 0.45 mm. On other runs of that inverter the force was up to 10.8 times too high.
  Where the centres read higher the force does not move, and `peak` itself is as it was. If you have printed a mechanism
  and push it by the `force` an earlier release gave, optimise it again and keep under the new one: the old one can
  break it (#996).
- `travel` is worked out from the lesser of the design's travel and the part as drawn's. A result that ends partly grey
  can move its output several times as far as the part drawn from it does.
- `force` and `travel` are null when the solid cells do not join the push to the output (a run stopped early, or hinges
  still grey) or to a support. They were a figure from the grey design, or Infinity. A program that reads them must now
  take a null.

### Added

- `result.stress.within` for a mechanism: whether both readings keep to the limit, to 2%, at its input force.
- A warning in `result.warnings` when a mechanism is over its limit at its input force, with the figure, where it is, by
  how much, and the force it may be pushed with; and one when no force can be given. `result.stress.drawn.apart` then
  says what the push is not joined to: `'output'` or `'support'`, or `'push'` when nothing solid takes it.
- A warning when a mechanism is joined only where cells meet at a corner, a hinge of no width, or when the shape drawn
  from it comes apart, whether it keeps to its limit or not. `result.stress.drawn.corners` and `drawn.outline` say
  which, and `drawn.travel` how far the output of the part as drawn moves.
- The README's "A mechanism's strength" has a worked robust example, its table the surface readings, and the readings on
  finer cells. The force from a run's own cells was 1.1 to 1.8 times too high by cells half the size, and up to 3.2
  times by the finest tried, so leave room.

### Printed sizes that moved

- None: every layout comes out as it did. Only what is reported of it changes.

## 0.11.0: a robust mechanism is given 700 steps

### Changed

- A mechanism optimised with `robust: true` is given 700 steps where `steps` is not given, flat or solid, with a stress
  or strain limit or without. It was given 300 (a solid 500), and since 0.10.0 a robust run ends only once the travel of
  its copy that moves least has held still, which takes most of that or more: the README's inverter took 238 to 298
  steps at 121 volumes a hair apart with Node 22, and 241 to 303 with Node 24, so three of those ran out of 300 steps.
  On macOS one of the tests' runs took 304. Nothing else changes: a mechanism without `robust` and the stiffest part are
  given 300 (500 for a solid) and the lightest layout under a stress limit 1000, as before, and `steps` given is kept
  (#651).
- Why 700, as measured on Linux with Node 24, each run allowed 2,000 steps: the README's and the tests' robust
  mechanisms took 246 to 295 steps to settle; `reference/inverter.mjs`'s inverter with `robust` added, 342; and of 47
  others like them (other volumes, springs, filters, cells, block sizes and outputs, a solid slab) 19 took more than
  300, the slowest but one 520 and one 960. 700 is twice the 342 and a third above the 520; the same inverter's count
  varies by a quarter for a hair's difference in volume, so less room than that would not hold. The one run of 960 does
  not fit: give such a run its own `steps`. On macOS and Windows only the tests' runs have been counted, in CI. Five
  took 264 to 304 steps on macOS and 262 to 283 on Windows. A sixth, at a volume of 0.2, took 311 on macOS, 329 and 374
  on Linux (Node 22 and 24), and 500 on Windows: a run that takes over about 440 steps on one machine may run out of 700
  on another.
- A wide filter on coarse cells can take more, or never settle. Of 56 more runs of the README's two inverters, with
  filters of 2 to 4 mm on 1 mm cells, 40 settled within 700 steps, 4 at 734 to 960, and 12 had not settled at 2,000.
- What it costs. A run stops when it settles, so one that settles takes no longer: the README's robust inverter takes
  its 246 steps, about 5 seconds, and comes out the same to the last digit given 300, 700 or 2,000. A run that never
  settles uses every step, so it takes 700 where it took 300. A robust mechanism under a stress or strain limit most
  often does not settle (of nine tried, three settled within 300 steps, one took 443 and five had not settled at 1,000),
  and the README's took 18 seconds where it took 7. Some with a filter of two cells or more do not settle either, with
  no limit, and also take more than twice as long. A solid that never settles takes 700 steps where it took 500, and
  solids are slow. To have a run as it was, give it `steps: 300` (`steps: 500` for a solid).
- The README no longer says to give a robust mechanism `steps: 400`. Its own runs still do, so its figures are as they
  were; it gains a table of those steps, what the copy that moves least gave on macOS (1.74 to 1.75 mm), and what its
  inverter under a strain limit gives with no steps asked for.

### Printed sizes that moved

- None in this repository: no example, picture or shipped result is a robust mechanism, and the README's and the tests'
  robust runs give their own `steps`, all but the new test's.
- A robust mechanism of your own that gives no `steps` comes out as another layout when it is next optimised, if its run
  used to run out of steps (`converged` false at 300 steps, or at 500 for a solid): it now goes on until it settles, or
  to 700. A part drawn from it changes shape, and its travel and peak stress with it. Most often that is a robust
  mechanism under a stress or strain limit, or one with a filter of two cells or more.
- The new layout can be the worse one, as a run that never settles is not better for more steps. The README's inverter
  under a strain limit of 0.15% (4.02 MPa) peaked at 3.29 MPa as made and moved 0.88 mm at 300 steps, inside its limit.
  At 700 it peaks at 4.13 MPa, 3% over its limit, and moves 0.26 mm. With no limit, the README's force inverter with a 2
  mm filter at a volume of 0.35 had a worst copy that moved 1.51 mm at 300 steps, and 1.18 mm at 700 (all on Linux, Node
  24). Where `converged` is false, check the stress and the travel before printing the part again.
- A run that settled within its steps comes out the same to the last digit, and so does every part that is not a robust
  mechanism.

Upgrading: nothing to change. `cad optimise` works each optimisation out once more, as after any change to the
solver's code.

## 0.10.0: the README links its reference on GitHub, and every export described; homepage on the docs site; a robust mechanism's worst copy moves the same within a tenth; a Poisson's ratio outside -1 to 0.5 is refused by name; a written stability policy; a Web Worker entry

### Fixed

- The README's L-bracket picture and its script, `reference/lbracket.mjs`, are linked on GitHub: the `reference`
  folder is not in the npm package, so the picture was missing on npm and the link went nowhere (#433).
- `codes` says what it holds in its JSDoc. Every export now has a sentence of its own on the package's new reference
  page on the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover.

Upgrading: nothing to change; no printed size moves and no finding changes.

- A mechanism optimised with `robust: true`: the copy that moves least (the design as made, made a little thin or made
  a little thick, which is what the run improves) now moves the same, within a tenth, for a hair's difference in the
  volume or in a machine's sums, where it has been measured: on Linux and Windows, not yet on macOS. The README's PLA
  inverter's moved 1.44, 1.49 or 1.72 mm at volumes of 0.29999, 0.3 and 0.300001; it now moves 1.70, 1.74 and 1.74 mm,
  and 1.64 to 1.75 mm at each of 121 volumes from 0.29994 to 0.30006, on Linux; on Windows, 1.72 to 1.75 mm at the
  five runs the tests make (#651).
- A robust mechanism's run no longer ends part way up the climb that follows its last sharpening. It ended when the
  travel of the copy that moves least matched what it was 10 steps before, whatever it did between: on Linux the
  inverter at a volume of 0.300011 stopped so with its thin copy at 1.57 mm, and on Windows, solved by multigrid, it
  ended with its thin copy at 1.55 mm where its other runs gave 1.73 to 1.75 mm. The travel must now hold within 0.1%
  at every one of those 10 steps (#651).
- Without `robust` a hair's difference matters less than it did, but still matters: the same inverter moves 0.94 to
  1.80 mm, where it moved 0.12 to 0.70 mm. That run improves only the copy made a little thin, so nothing in it holds
  the travel as made. Use `robust: true` for a mechanism you mean to make (#651).

- A `nu` of 0.5 or more in a solid design, above 0.5 in a flat one, or -1 or less in either, is refused as the design
  is read (`discretise`), in a plain sentence with code `topopt.material`, in the words `analyse` uses. `discretise`
  took any number before, and the run then stopped inside the solver, with a message that named one of its functions.

Upgrading: a design with such a `nu` now stops with that sentence; give the material's own figure, about 0.35 for
printed plastics. Every other design gives the same answer, and no printed size moves.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/topopt/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.
- The CHANGELOG's sections for 0.3.5 and 0.3.7, versions never published to npm, are folded into the next
  version that was, with a line saying so.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

- A mechanism takes steps half as long as before: `optimise`'s `move` is 0.1 for a mechanism and its `tol` 0.005, where
  neither is given (0.2 and 0.01 for every other problem, as before). `optimise(spec, { move: 0.2, tol: 0.01 })` gives
  the steps as they were: without `robust` the run is then as it was before, and with `robust` it still ends by the
  new rule above.
- A robust mechanism's run takes a few more steps (the README's inverter 238 to 298 over those 121 volumes, where it
  took 226 to 290). The default for a flat part is 300 steps, which the longest of those only just fits: give a robust
  mechanism `steps: 400`, as the README's runs have. A run whose steps ran out says so (`converged` false, and
  `cad optimise` prints "stopped before it settled (raise steps)"), and may have stopped part way up the same climb.
- A robust mechanism optimised under a stress or strain limit, whose travel does not hold still, now runs to its last
  step and says it did not settle (`converged` false) where it used to stop on a chance match and say it had: the
  README's, 400 steps where it took 369. More steps do not settle it (1,200 did not), so for this one `cad optimise`'s
  "raise steps" is no help: read its travel and its peak stress as one run's figures, as the README says.
- Not settled, and said in the README: a robust mechanism's travel as made (`result.mechanism.travel`). Most often it is
  the same as its worst copy's (1.69 to 1.76 mm at 114 of the 121 volumes), but at 7 of them the run ended in another
  layout, whose copy as made moves 2.68 to 3.05 mm while its thin and thick copies move as far as the others' do. Plan
  on the copy that moves least: the least of `travel`, `copies.eroded` and `copies.dilated`.
- The README records every setting tried, and what is still sensitive and why: a mechanism without `robust`, a robust
  mechanism's travel as made, and a robust mechanism optimised under a stress or strain limit.

- A flat (2D) design whose material's Poisson's ratio `nu` (a rule set's `poisson`) is exactly 0.5, a rubber's, is
  refused, as `@rulecad/fea`'s `analyse` refuses it. It was taken before, and solved. Give a figure just under, such as
  0.499: the answer is all but the same.

### Printed sizes that moved

- Every mechanism topopt optimises comes out as another layout, so a part drawn from one changes shape when it is next
  optimised, and its travel and peak stress with it: the inverter above, without `robust`, moves further and peaks at
  17.9 MPa under 10 N in place of 5.0. Check its stress and travel before printing it again. Parts that are not
  mechanisms (the stiffest for a volume, the lightest under a stress limit) are as they were.

Upgrading: nothing to change. `cad optimise` works a mechanism out again, as its kept result came from the older solver.

### Added

- `@rulecad/topopt/worker` runs the optimisation in a Web Worker, so a page stays responsive while it works:
  `topoptWorker()` gives `optimise(spec, { onStep })` as a promise of what `optimise` gives, each step reported to
  `onStep` as it is made, and `cancel()` to stop a run part way and `close()` to stop the worker.
  The worker's module, `dist/worker.mjs`, is the package and all it imports in one file, made when the package is
  packed, so it loads as published, with no import map (a worker cannot use the page's); from a CDN as well. A
  refusal comes back as an error with its code. It needs Web Workers (a browser, Deno or Bun), not Node.
- `@rulecad/topopt/codes` lists the worker's codes (`worker.cancelled`, `worker.failed` and the rest) with the rest.
- The package now ships that one built file, `dist/worker.mjs`, beside its sources. It holds a copy of `@rulecad/fea`, so topopt is
  released again whenever fea is.

Upgrading: nothing to change; existing imports are as they were. No check passes or fails differently, and no printed
size moves.

## 0.9.0: discretise gives a named Spec type; Finding codes listed with their meaning and fix; printable is now printableDensities, and bounds is regionBounds; README examples run as written; The types of outlines(), refine() and a model's evaluate match what they take

### Fixed

- `discretise` was declared to give a bare `object`, so `optimise` and `model`, which take what it gives, were no
  better typed. It now gives `Spec` (exported from `@rulecad/topopt`): the grid, its origin, each cell's state, the
  held directions, the load cases and the problem's options carried on. `model` and `optimise` take a `Spec`.

Upgrading: nothing to do. TypeScript code that read fields of the spec as `object` now sees them typed. No result
changes.

- The README's JavaScript examples run as written, each copied into a file of its own. Every block imports what it uses.
  New: a table of what `discretise` takes, the MBB beam of the published 88-line code as a block that prints its 127
  steps and 218.80, the 3D example made printable with `printableDensities` before it is drawn, with its run time, and
  `reduce` shown on a surface of its own. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

- `outlines()` takes a grid's `nz` (a flat grid: 1, or left out), `refine()` its `smooth` option (box-blur passes over
  the fine cells) and a model's `evaluate` its `multipliers` (the stress limits' own, carried from the step before):
  each read these all along, but their types left them out, so TypeScript rejected them and the published types
  failed to compile in a strict project.

For someone upgrading: nothing changes in what the package does, and no printed size moves.

### Added

- `@rulecad/topopt/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

### Changed

- `printable(size, density, { up, ... })`, which empties the cells nothing holds up, is now `printableDensities`
  (#490). Every other library's `printable(model, printer)` gives findings; this one rewrites densities, so it has a
  name of its own. Its refusals name `printableDensities`.
- `bounds(region)` is now `regionBounds`: it gives one list of numbers (`[min x, min y, (min z), max x, ...]`), where
  @rulecad/fea/geom's and @rulecad/printcheck's `bounds` give the lowest and highest corners (`{ lo, hi }`).

Upgrading: `printable` and `bounds` still work for one more release and are the same functions; move to
`printableDensities` and `regionBounds`.
No result changes.

## 0.8.0: A 3D result's surface is a closed solid even where the part touches itself along an edge; every refusal carries a code, the field at fault and what it got, with its words kept; topopt takes its point in a polygon, its loop area and its small solve from @rulecad/fea/geom

### Fixed

- Where a solid result touched itself along an edge (two solid cells meeting only at an edge on the grid's faces,
  common on an all-or-nothing result), `surface` joined the two pieces of surface that meet there: two faces took
  the edge the same way round, and the slivers beside it (triangles with no area) were left in place. Slicers read
  such a file as not a closed solid and mend it each in their own way, so what printed could differ from what was
  checked. Of 20 seeded all-or-nothing grids, 15 drew such edges (issue #860).
- Now the two pieces are kept apart, each with corners of its own in the same place, so every edge is taken by one
  face each way round, and the slivers beside them are taken out like any other. A flat sliver whose short edge
  can't be collapsed without folding the surface is flipped instead, and a flat tetrahedron left by itself, which
  encloses nothing, goes whole.
- A piece of the surface that encloses nothing is taken out: a fin of no thickness (a triangle and the same triangle
  facing the other way, common on an all-or-nothing result where pieces met along an edge) or a pocket
  pressed flat onto a grid face. Printed they were nothing; in the file they were loose bits.

Upgrading: nothing to do. No corner moves, so nothing printed moves; the mesh can have a few more corners (one more
at each end of an edge where two pieces met), and pieces that met only along an edge are now separate pieces of the
mesh, as they are when printed. So `@rulecad/cad`'s optimise can now list such a piece among the loose pieces it
drops (`dropped`) when it is far from every fixed region.

### Changed

- Every refusal goes through `@rulecad/fea`'s `refuse`: the `Error` it throws keeps its words and carries `code`
  (`topopt.size`, `topopt.count`, `topopt.material`, `topopt.load`, `topopt.region`, `topopt.option`,
  `topopt.process`, `topopt.symmetry`, `topopt.grid`, `topopt.input` or `topopt.mma`), `field` (such as `filter`,
  `material.E`, `cases.lod`, `grid.nx` or `density[4]`) and `got` (what was given there). `optimise({})` still says
  "filter: the filter's radius is a distance above 0 mm, …", now with the code `topopt.size` and the field `filter`.
- `optimise`, `model` and `discretise` refuse null, or anything else that is not an object, as their spec, problem or
  options with the code `topopt.input`, and `discretise` refuses a problem with no space (`topopt.region`, field
  `space`), where before they met JavaScript's own `TypeError`.

Upgrading: nothing to do; read `e.code` and `e.field` rather than the words if you tell refusals apart. No figure
changes, so no printed size moves. (`@rulecad/cad` keeps an optimisation's densities by the code that made them, so a
kept result is optimised again once.)

- A region drawn as a polygon (`points`) tests a point inside it with the kit's shared even-odd test, `area()` is
  `@rulecad/fea/geom`'s `signedArea`, and the method of moving asymptotes solves its small Newton step with the
  shared Gaussian elimination. The same answers as before (the repository's kept optimisation histories are the same
  to the last digit); a point exactly on a slanted edge of a polygon region may now read the other way, a rounding
  apart. Where the step's curvature has no solution the slope is taken, as before.

Upgrading: needs the release of @rulecad/fea that has `@rulecad/fea/geom`. No printed size moves.

## 0.7.0: bad input refused by name, evaluate gives its penalty, surfaces without slivers; the code split into modules by concern, every result unchanged; each optimise strategy is its own step over one loop, every result unchanged

### Changed

- `discretise` refuses a slip in one number by name, saying what to give, before any maths. Before, most of these
  ended in "cell 0's stiffness is NaN", which points at the densities, or were taken silently: a filter, stress limit or
  bridge that is not a number above 0; a flat (2D) problem without a thickness; a material without a modulus `E` above
  0 or a Poisson's ratio `nu`; `steps` that are not a whole number from 1; a load case whose force is 0; a case weight
  below 0, or every case weighted 0; a `cases` entry naming no load case (a misspelling); a `bridge` without an
  `overhang`; and a cell so small the grid would pass ten million cells (once a raw "Invalid array length"). Ten
  million is about 115 times the largest grid the kit's own designs optimise (the showcase's guitar hanger, 86,016
  cells) and 28 times its largest check of a part on fine cells (the bench bracket on 0.8 mm cubes, 351,232). A
  design that gave any of these now stops with the message instead of optimising: fix the number it names.
- `model()` refuses a hand-built spec's filter, `E` or 2D thickness the same way.
- `outlines`, `surface`, `printable`, `despike`, `voids` and `refine` refuse a grid that is not whole numbers of cells,
  a missing cell size where one is needed, densities that are not one number a cell, a solid grid given to `outlines`
  or a flat one to `surface`, and a build direction that is not a sign and an axis (`'z'` was taken as `'+z'`, and none
  at all was a raw JavaScript error). `refine`'s factor must be a whole number from 1 (0 or -3 used 1, 2.5 was rounded).
  `mma` refuses a value or gradient that is not a number, leaving x as it was (a NaN moved it somewhere meaningless).
- A problem's `overhang` must be a sign and an axis too: `'z'` (or `'y'` in 2D) was taken as `'+z'` (`'+y'`), with the
  grid's padding split round the part rather than the bed side kept flush; it is now refused by name. Write `'+z'`.
- `surface` takes out the triangles with no area it left where the surface meets the grid's faces (69 of 17,894 on the
  README's 3D example; 32 were still there after `reduce`): each is flipped away, no corner moving, two corners a
  few millionths of a cell apart are joined, and a pocket made of them alone (it encloses nothing) goes whole. The
  surface stays closed. Where the surface touches itself along an edge (two faces taking it the same way round), the
  faces there are left as they are, so a few slivers can remain beside such an edge. A surface without them is drawn exactly as before. No printed size moves:
  the faces taken out had no area, and the volume enclosed is unchanged.

- `topopt.mjs` was one file of over 4,000 lines. It is now a short main module that gathers seven others by concern:
  `regions.mjs` (problems in shapes and `discretise`), `filters.mjs` (the density, overhang, tie, draw, tool and feature
  filters), `model.mjs` (the part analysed, with its gradients, and the virtual temperature), `mma.mjs` (the method of
  moving asymptotes), `optimise.mjs` (the optimisation, and `grey`, which it uses to pick a sharpened result),
  `draw.mjs` (outlines, surfaces and the checks of a result) and `words.mjs` (how messages write values). The package
  exports the same names as before, and imports of `@rulecad/topopt` need no change.
- No number moves: three small problems (the stiffest part, a mechanism, voids prevented) are held to the bit, every
  step of their history, by a new test, and the README's examples and every problem in the tests gave the same results,
  to the bit, before and after. No printed size moves.
- A comment on robust stress-limited runs said the dilated copy's material is what is made least; it is the design as
  made's, as the code always did. The comment now says so.

For someone upgrading: nothing to do. A copy that reads `topopt.mjs` as a file of its own (rather than through
`import`) must now take every module of the package.

- `optimise` ran its five strategies (the lightest layout under a stress limit, a mechanism, the worst of a robust
  mechanism's three copies, voids prevented, and the optimality criteria) as branches of one long loop that shared
  about fifteen variables. Each is now a step function of its own, keeping its own state, and `optimise` is one loop
  that calls the chosen one's step, counts, tells `onStep` and stops. The README's new section "Adding a strategy"
  says how to add one.
- No number moves: every step's figures and densities, and the result, of nineteen problems across the five
  strategies (the README's, the tests', with overhang, milling, a feature, a mirror, 3D and robust variants) were
  compared to the bit before and after, and `test/history.test.mjs` now holds one problem of each strategy. No printed
  size moves.

### Added

- `model().evaluate()` returns `penalty` (what kept material nothing holds up costs, with a build direction and keep
  regions; 0 otherwise), its gradient `dpenalty`, and `dcompliance`, the compliance's own gradient. `dc` is documented
  as what it always was: the gradient of the compliance plus the penalty, the penalty's weight held at its value at x.
  An optimiser of your own that took `dc` for the compliance's gradient can use `dcompliance`. `dc` itself is unchanged.
- The README gives each example's time and memory (the 3D one: about 1.6 s a step, 3 to 7 minutes).

For someone upgrading through `cad`: the change to the solver's code makes cad optimise each kept result again once
(cad keeps densities by topopt's code), and the change to `surface` redraws kept shapes once. The densities found are
the same.

### Fixed

- The densities `onStep` is given at each step, and those `model().physical()` gives, were the model's own array,
  which the next call overwrote: a caller that kept them without copying saw every step as the last. Every array the
  model gives is now the caller's to keep (no later call changes it), as are the temperatures
  `virtualTemperature().evaluate()` gives.

For someone upgrading: nothing to do. A copy of the densities taken in `onStep` is no longer needed, but does no harm.
A run can take a little more memory for a moment, as each call works on arrays of its own. As cad's key for kept
results reads these modules, `cad` optimises each kept result once more, to the same densities.

## 0.6.0: A rules material goes in as it is; A stress-limited layout is judged at its surface, optimised again when it reads over, and says when it still does

### Added

- `discretise`, `model` and `optimise` read the material through `@rulecad/fea`'s `material()`, so a rule set's
  `{ modulus, poisson }` from `@rulecad/rules`, or the rule set itself, goes in as it is, where `{ E, nu }` was asked
  (issue #493).
- Upgrading: nothing changes for a material given as `{ E, nu }`. No printed size moves.

### Fixed

- The lightest layout under a stress limit held the limit at its cells' centres, half a cell inside the part, and was
  reported as within it while its surface, where a bending part peaks and where cad check's `min_safety` reads, was
  over: the tests' cantilever at 40 MPa read 66.9 MPa at its surface. Now the limit is judged at the surface of the
  part as drawn, away from the cells beside a support or load (within 3 mm, where stress on a few cells reads higher
  the smaller the cells, as cad's analysis says it). A settled run that reads more than 2% over there is optimised
  again, up to twice, holding its centres to a lower limit, and the run that reads lowest at its surface is kept.
  `result.stress` gains `within` (whether it keeps to the limit), `held` (the centre limit of the kept run), `runs`
  and, in `drawn`, `at`, `beside`, `away` and `judged`; a part still over gets a warning with the figure, where and by
  how much. `steps` counts every run's.
- Upgrading: a stress-limited layout whose surface read over its limit may now come out heavier (the L-bracket on
  2 mm cells at 25 MPa: 43% of its space before, 69% after three runs, its surface from 30.8 to 24.8 MPa) and takes
  two or three times as long; one within its limit at the first run is unchanged. The cantilever at 40 MPa, over only
  beside its held edge, is unchanged.

## 0.5.0: a flat problem takes a polygon load, refuses a region that cannot meet its plate by name, and exports growRegion; stress-limited results are sharpened and report their greyness; printable holds its 45-degree rule; a mechanism that barely moves says so, and the plain mechanism mode's objective is scaled

### Fixed

- In a flat (2D) problem, a load given as a polygon (`points`) stopped `discretise` with "Cannot read properties of
  undefined (reading '0')", as `resultant` read the load's centre point, which a polygon has none of. A load without a
  point (a polygon, or a mesh) now acts at the middle of its bounding box when its twist is worked out.
- In a solid (3D) problem, a load drawn flat (a polygon, or a box or point given only x and y, which is a prism through
  the part) gave a case's twist as NaN, so a balanced pair of such loads lost its twist from the result unseen. It now
  acts at the height of the case's other loads (or 0), so it adds no lever along z.
- A support, load or output that cannot meet the problem's grid is refused by name, saying what is wrong and what to
  give instead. In a flat problem that is a cylinder lying along x or y, a box with three sizes, or a solid mesh not
  read as its section; in a solid problem, a point or cylinder across z given only x and y. Each used to be reported as
  "isn't on any material", which sent the user to move it rather than to change its shape.

- The overhang filter printed a fully held solid cell at up to 1.004, so `result.unsupported`, a share from 0 to 1,
  could come out below 0. Printed densities are now held to at most 1 (their slope is 0 where the cap holds).
- The README said `surface()` with `overhang` tips faces steeper than the limit back to it; that is only with
  `tip: true`, which is off by default. It now says what is done by default, what `tip` adds and why it is off.

For someone upgrading: stress-limited layouts and every layout with a build direction can change, and cached
optimisations run again. No printed size of a part already drawn moves.

- A compliant mechanism whose output, as made, ended barely moving (the robust PLA inverter under a strain limit ended
  at 0.0085 mm of travel) was reported like any other: a layout that does not move keeps any stress limit, so neither
  the result nor the tests said so. `result.mechanism` now gives `firstTravel`, how far the first step moved the output
  (either way), and `barelyMoves`, true when the output as made travels less than that; `result.warnings` then says
  the mechanism barely moves and to run it again with the volume a hair either side, or a looser limit.
- The plain mechanism mode handed the optimiser the output's travel as it was, in millimetres, while the worst-of-three
  mode (`robust: true`) divided it by the first step's. The plain mode now divides it too, so the run goes the same way
  whatever the part's stiffness or force.

For someone upgrading: a plain (not robust) mechanism optimises to a different layout from before. The tests' PLA
inverter now moves its output 0.35 mm as made where it moved 1.87 mm (its eroded copy, which is what is optimised,
moves about the same, 16.5 mm against 16.7); check the travel of any mechanism you made with it. Cached optimisations
run again. No printed size moves unless you print a new mechanism layout.

### Added

- `growRegion(region, mm)`: a region grown all round, the rule supports, loads and outputs are caught by (a box's
  sizes by twice the distance, a ball's or cylinder's radius by it and a cylinder's length by twice it; a polygon or
  mesh as drawn). cad's flat analysis now uses it rather than a copy of its own.

For someone upgrading: a problem whose support or load could never touch its grid now stops with a plain refusal
instead of "isn't on any material". Cached optimisations run again, as the solver's code is part of their key. No
printed size moves.

- Every `optimise` result has `grey`, the share of its design cells neither empty nor solid. A stress-limited result's
  `stress.drawn` gives the peak stress of the part as drawn (each cell solid at half density or more, else empty),
  `peak` at the cells' centres, as the limit reads it, and `surface` at its surface, as fea's `surfaceStress` and cad's
  strength checks read it. `warnings` says when a stress-limited result ends more than a tenth grey, and to check it on
  smaller cells.

### Changed

- A stress-limited run (`stress` without `volume`) used to stop at a projection sharpness of 8 with about a third of
  its cells grey (between empty and solid; the tests' cantilever at 40 MPa ended 45% grey), so its peak stress was a
  blurred part's. Once it has settled, it is now sharpened: the projection at 16, 32 and 64, up to 25, 50 and 50 steps,
  the multipliers held, until under a tenth of the design is grey and the limit holds. If no step does both, the least
  grey design that kept the limit is kept. The cantilever ends 8% grey, with about a fifth less material. A run stopped
  by its step count before it settled is not sharpened. Stress-limited results come out crisper and lighter, and take
  up to 125 more steps.
- `printable()` in 3D held a cell up by the cells diagonally below it, touching it only at a corner, so a staircase
  leaning 54.7° from vertical passed its 45° rule. It now holds a cell up only by the cell straight below and that
  cell's four side neighbours, as the optimiser's overhang filter does. Some 3D results lose a few more cells to it.

## 0.4.2: follows @rulecad/fea 0.5.0

### Changed

- Takes @rulecad/fea 0.5.0.

## 0.4.1: the virtual temperature sits with the solver

### Fixed

- `virtualTemperature`, which `model()` calls for `voids: 'prevented'`, and the two small rounding helpers the
  solver's refusals use, moved above the `// ---------- shapes from results ----------` line. Everything above that
  line decides the densities, and `@rulecad/cad` keeps an optimisation's densities by that code, so a change to the
  virtual temperature was not seen there and old densities were read.

For someone upgrading: nothing to do; the code is the same, only where it sits in the file. Results do not move.

## 0.4.0: dead code removed and documentation put back on its functions; the method of moving asymptotes written afresh from Svanberg's papers, so all of topopt is MIT; needs Node 22.13 or later, the version the kit is tested on

### Changed

- `lift()`, a function nothing called, is deleted (`settle()` fills downward bumps with `fill()`, and the comment
  above it now says so). The documentation of `discretise()` and of `model()` sat above other code, so editors and the
  generated types showed it on the wrong thing; each is now directly above its function. No printed size moves, and
  nothing a design or a check does changes.

- `mma`, the step the stress-limited, mechanism and vent optimisations take, is written afresh from Svanberg's
  published papers (his 1987 paper and his 2007 notes "MMA and GCMMA, two methods for nonlinear optimization"), in
  place of the code that followed his GPL-licensed MATLAB `mmasub.m` and `subsolv.m`. Its subproblem is now solved by
  the dual method of the 1987 paper, to the same answer the notes' own solver comes to. The whole package is now under
  the MIT licence: THIRD-PARTY.md, the note on the old code, is gone, and the README's Licence section says so.
  Versions 0.2.2 to 0.3.9 carried the old code: if you copied `mma` from one of those, take it again from this one.
- `mma`'s signature and its step are as they were.
- Stress-limited, mechanism and vent results differ, since each step comes out a little differently (by about 10⁻⁵
  of a cell's density) and the differences grow over hundreds of steps. Measured on topopt's own tests, before and
  after: the lightest cantilever under 40 MPa uses 50.7% of its space (51.5% before), under 20 MPa 77.3% (76.1%),
  robust under 20 MPa 91.1% (89.1%), each keeping its limit; the force inverter moves 1.65 (1.58); the PLA inverter
  1.87 mm (1.81), made a little thin 16.7 mm (0.92), made a little thick 0.017 mm (0.023), its peak at 10 N 7.7 MPa
  (12.1); robust, 2.56 mm (2.99) with its worst copy 1.50 mm (0.92); robust under a 0.15% strain limit it ends well
  under the limit (0.28 MPa against 4.03) but hardly moving, 0.008 mm (1.90). The vented twist is the same to seven
  figures. The README's L-bracket, lightest under 25 MPa, uses 37.5% of its space (39.4%), compliance 433 N·mm (426), peak 26.2 MPa on its cells (the same) and 37.8 MPa as made (36.6); its picture is redrawn. The mechanism figures are that sensitive with the old code too: given a volume of 0.300001 in
  place of 0.3, the old code moved the PLA inverter's output 0.30 mm, not 1.81, and its robust run under the strain
  limit 0.66 mm; the new code, at 0.300001 and 0.29999, 0.77 and 0.56 mm. The README's tables now give the new
  figures and say so. Stiffest-layout results (a volume, no stress limit, no mechanism, voids allowed or refused) do
  not change at all: they never used `mma`. The kit's examples and templates optimise only stiffest layouts, so no
  printed size of theirs moves.
- A stress-limited optimisation runs several times faster: the step's subproblem is cheaper to solve.
- Every optimisation's cached result is worked out again once, since cad's cache key includes topopt's code.

- @rulecad/topopt now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.3.9: topopt says where its method of moving asymptotes came from; the copies of the published MATLAB codes leave the repository

### Added

- A note, THIRD-PARTY.md, shipped with the package: `mma`, `subsolve` and `gauss` in topopt.mjs follow Krister Svanberg's MATLAB `mmasub.m` and `subsolv.m`, Copyright (C) 2006-2009 Krister Svanberg, which are under the GNU General Public License version 3 or later. The rest of the package is MIT. The three functions are being rewritten from his published papers; until then, treat them as possibly under the GPL if you reuse them. The README gains a Licence section saying the same. The code is unchanged: nothing a design builds, and no printed size, changes.

### Changed

- `reference/top88.py` and `reference/top3d.py`, Python copies of Andreassen and others' top88.m and Liu and Tovar's top3d.m that the tests' reference numbers were worked out with, are gone from the repository: top88.m's authors reserve all rights to it, and top3d.m's terms were not checked. They were never in the npm package, so nothing you install changes. The tests keep the same numbers, and their comments and the README now cite the original codes and papers and say the numbers were worked out with copies kept outside the repository. To work them out again, run the original MATLAB codes, which each paper prints in full. The two files remain in the repository's git history; nothing a design builds, and no printed size, changes.

## 0.3.8: robust stress limits and mechanisms; tool radius, draft, several sides, voids prevented, the thinnest member

0.3.7 was never published to npm: its changes first went out in 0.3.8, and are listed here with its own.

### Changed

- Experimental: a robust mechanism under a stress or strain limit varies with the machine's floating point (within 2% of the limit to 5.7% over, and on one machine in more than one piece). The README says so and to check the drawn result.

- A robust mechanism under a stress or strain limit stops only once the design as made keeps to it (within 2%). Its travel could settle first, and where it stopped then rested on the machine's floating point: on Linux the design as made ended 9% over, on macOS within the limit.

### Added

- `robust: true` on a problem: the design is optimised as three copies, as made, eroded (a little thin, threshold
  0.7) and dilated (a little thick, 0.3). With a stress or strain limit and no output, the lightest layout that keeps
  the limit on every cell of all three (da Silva, Beck and Sigmund 2019): on the tests' cantilever at 20 MPa, made
  thin the plain layout peaks at 103 MPa, the robust one at 20.0 MPa, for 89% of the space against 76%. A mechanism
  maximises the worst copy's travel by the bound formulation (an extra MMA variable): on the PLA inverter the worst
  copy moves 0.93 mm against 0.023 mm. A robust mechanism with a stress or strain limit is optimised under it on the
  three copies (limits relaxed by density cubed; cells at supports, input and output not limited): at 0.15% the
  design as made peaks at 4.03 MPa against 4.02 MPa, where the plain layout peaks at 12.1 MPa. Refused by name with a
  volume alone, or a value other than true or false.
- `result.stress.copies` (`eroded`, `dilated`): every lightest layout's and every limited robust mechanism's copies'
  peaks. `result.mechanism.copies`: every mechanism's copies' travels.
- `densityFilter(size, radius, { pad })`: with pad, cells past the grid's edges count as empty (Clausen and
  Andreassen 2017). A robust mechanism uses it, and keeps the cells at its supports, input and output solid.

- `tool` (mm, with `mill`): a flat end mill's radius. `toolFilter` closes each layer across the tool's axis by a disc
  that size, so no pocket is narrower than the tool and every inside corner seen from it is rounded to its radius. In
  2D, `mill: '+z'` with a tool cuts a plate's profile through along z. Refused by name under a cell, or without mill.
- `mill: ['+z', '-z']`: milled from several sides, a setup each; a cell stays only where no side's tool reaches it.
  A side given twice is refused by name.
- `draft` (degrees, with `cast`): the part narrows towards the side it is drawn off, a step out every whole number of
  layers in 1 / tan(draft). Refused by name outside 0 to 45 degrees, or where the grid is too shallow for one step.
- `voids: 'prevented'`: enclosed voids prevented as the part is optimised, by the virtual temperature
  (`virtualTemperature`, Liu and others 2015) kept under a cap.
- `feature` (mm): the thinnest member, held by an opening filter (`featureFilter`) of up to three cells across;
  nothing to do where a cell is already as wide; wider is refused by name with the cell size that holds it (a third
  of the feature, rounded up so the size asked for passes) or the feature the grid holds (rounded down).
  `featureCells(feature, h)` and `thin(grid, density, { radius })` give the ball and the cells in narrower members.
- `undercuts(grid, density, { from, tool, draft })` also counts what a tool of a size, or a draft, could not make.

### Fixed

- The stress limits' gradient was projected at the design's threshold for every copy; it now uses the copy's own
  (no effect before: only the design as made was ever limited).

- An empty cell no longer crashes the optimality criteria's update.
- A tool under a cell is refused with cells no bigger than the tool, rounded down (to the nearest, 1.237 mm asked
  for 1.24 mm cells, still too big).

### Not done

- The L-bracket's inside corner still stays sharp (issue 39): robust, on 1.6 mm cells, its peak as made is 27.5 MPa
  against 25. Limiting cells at their corners or Gauss points empties the corner cell but takes 68 to 76% of the
  space and does not settle; not built in. The README has the figures.
- A limited robust mechanism's dilated copy can end over the limit (66% over on the inverter at 0.15%).

## 0.3.6: fewer triangles, problems in 2D from a part; stress-limited optimisation

0.3.5 was never published to npm: its changes first went out in 0.3.6, and are listed here with its own.

### Added

- `reduce(mesh, { tolerance, lo, hi, overhang })`: a closed surface with fewer triangles. Edges are collapsed
  cheapest first by quadric error (Garland and Heckbert 1997), each corner kept within `tolerance` mm of the planes
  it came from; a collapse that would open, pinch or fold the surface is refused, corners on the grid's faces stay on
  them, and with `overhang` no collapse adds area past the printer's limit or leaves a new tip. Refused by name with a
  tolerance that is not a distance above 0. On the bracket bench's printable result, 0.1 mm took 75,592 triangles to
  21,124 with the volume within 0.01%.
- A part's mesh can be a region of a flat (2D) problem: `{ triangles, flat: true }`, its section halfway up.
- The docs site runs the MBB beam live in the browser, in a worker, with this package's own code.

- `strain`: a strain limit in place of `stress` (0.02 is 2%), times the material's E. Both at once is refused.
- A mechanism (a problem with an `output`) given a stress or strain limit is optimised as before, then checked at its
  input force: `result.stress` gives its peak (MPa, in cells at least half solid), the limit, and the input force and
  output travel that take the peak to the limit (the part is linear, so both scale with the force). With `strain`, the
  peak and limit as strains too. Optimising a mechanism under the limit is still to come.

### Changed

- A problem's `volume` is optional in its type, as it already was with a stress limit.

## 0.3.4: process filters
### Added

- `symmetry: { mirror, turns, axis }`: the same either side of the grid's middle planes (mirror `'x'`, `'xy'`, ...)
  and each half or quarter turn about its middle (turns 2 or 4; a quarter turn needs a square grid across its axis).
- `extrude: 'x' | 'y' | 'z'`: one section all along an axis, a part cut from a bar or plate of the profile.
- `mill: '+z'`: milled from that side, so no undercuts: a cell is as solid as every cell between it and the tool.
- `cast: '+z'` or `cast: { draw: 'z', parting }`: cast in a mould drawn off one way, or in two halves drawn off both
  ways from a parting plane (mm along the axis; the space's middle by default). The spec holds the plane's layer.
- `tieFilter`, `drawFilter`: the filters themselves. `undercuts(grid, density, { from, parting })`: the empty cells a
  tool or mould half could not reach. `voids(grid, density)`: enclosed empty pockets (powder a powder bed print can't
  lose, a casting's trapped core), each with its volume and centre.
- `grey(density, passive)`: the share of the design cells neither empty nor solid (between a tenth and nine tenths).
- A problem with two of overhang, mill and cast is refused, as is a mirror or turn that swaps the tool's side, the
  draw or the build direction for its opposite, or a quarter turn that moves it onto another axis (a mould in two
  halves parted at the grid's middle may be mirrored or half turned across its draw).

No existing result changes: a problem with none of the new fields is optimised exactly as before.
