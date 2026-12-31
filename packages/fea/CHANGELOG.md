# Changelog: @rulecad/fea

What changed in each release, for someone upgrading a workspace.

## 0.11.0: Load cases that are sums of a few loads, each solved once; A load spread along an element still lies on it once the element is cut

### Added

- `frame(model).combine(parts)` solves each of a few loads once and gives the statics of any sum of them. `soonest(sums)`
  gives the sum that buckles the frame soonest, solving only those that could be worst: each of the others is shown by a
  test not to be. This holds too for a frame that hangs from its pins (`loose: 'hold'`). Where sums tip the frame over,
  `tipping` lists them. `under(sums, limit)` gives every sum that buckles the frame at a factor under a limit.
- `sizing` takes `parts`, and a case may give a `sum` of them in place of its own `loads` and `gravity`. A frame with
  loads that may each act either way is sized under every mix of them without a solve for each. The result's `solves`
  says how many it took.

- `subdivide` gives each piece `cutFrom`, the names of the elements it was cut from. A spread load given to a solve of
  the cut frame may name the element as it was before, and lies on all its pieces. An element may carry `cutFrom` too:
  a list of names, none of them an element still in the frame, or it is refused (`fea.frame.input`).

### Fixed

- `sizing` solves cases that put the same loads on the frame once, and the frame's modes once for the same masses. Every
  figure is as before to rounding. Of cases that come to the same figure but for rounding, the one named may differ.

No printed size moves.

- `sizing` judges buckling under a case, or a part, with a load spread along an element. It cut the elements for
  buckling and then refused the load: `names element "x1", which is not in elements`. Only the model's own loads
  followed the pieces.
- `subdivide` gives no name twice. The pieces of an element `x`, and the nodes made in it, are named `x/1` and on. Where
  a frame had an element or a node `x/1` already, a load that named it went on the piece of `x`, and a node by that name
  was written over. Buckling and sizing could pass a frame that fails. In such a frame the new names are now `x//1` and
  on. Every other frame's names are as before. Two elements of one name are now refused by `subdivide` itself.

No printed size moves.

## 0.10.1: a refusal's stack starts at the function that refused

### Fixed

- The stack of an error made by `refuse` starts at the function that refused, not in `refuse` itself. A stack keeps ten
  calls, so there is room for one more of the caller's (#1002).

### Printed sizes that moved

- None.

## 0.10.0: multigrid stays quick on grids that halve only once or twice; every export described; homepage on the docs site; long lines wrapped; the 1 mm defaults are written down; a written stability policy; a stopped worker thread's reason is never lost; a Web Worker entry

### Fixed

- `solve` and `analyse` with `mg` are quick on a grid whose sides halve only once or twice. The coarser grids ended at
  the first odd side, and solving that grid directly was nearly all the work: a cantilever of 50 × 26 × 26 cells took
  about 9 s and takes about 2, 26 × 26 × 26 about 5 s and now 1. A coarser grid with an odd side is now halved rounding
  up, where that is estimated quicker than solving it directly. `levels` is larger for such a grid.
- The `warning` that a solve is slow is now given only for a part so long and thin that a direct solve is its quickest
  way, and with so many cells that it takes seconds (1,900 × 15 × 1). It says that larger cells are quicker, and no
  longer asks for sides of a multiple of 8 cells.
- `@rulecad/fea/threads`: the calling thread takes a share of each job, where it only waited. The workers let go of the
  grid used longest ago, not of the one that came first. V8's `gc` no longer reaches other threads that start while
  the workers do: the process's flag is on only for the few milliseconds in which a worker first takes it.

Upgrading: nothing to change. The answers are the same to the solver's tolerance (those of the grids above moved by
under one part in ten thousand million), so no check passes or fails differently, and no printed size moves.

- `codes`, the finding codes in `@rulecad/fea/codes`, says what it holds in its JSDoc. Every export now has a sentence
  of its own on the package's new reference page on the docs site (jonibach.github.io/rulecad/docs/reference/), read
  from its JSDoc, and in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README and the types say that `grid` takes a cell side `h` of 1 mm, and `analyse` a thickness of 1 mm, where you
  give none (#547); the types asked for `h` though it could be left out.

Upgrading: nothing to change. No answer changes, and no printed size moves.

- `@rulecad/fea/threads`: when a worker thread stops, the `fea.thread` refusal always says why: "worker thread 1 of 3
  stopped (exit code 3), so the solve stopped". Now and then, on a busy machine, it said only "worker thread 1 of 3
  stopped": the worker marked itself stopped before it had written its reason, and the calling thread could read
  between the two. Each worker now writes its reason first, in memory of its own.

Upgrading: nothing to change. The refusal's code and words are the same, no answer changes and no printed size moves.
(`@rulecad/cad` keeps an optimisation's densities and a motor mount's check by the code that made them, this module's
too, so each kept one is worked out again once, to the same result.)

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/fea/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- No line of `fea.mjs` and `layout.mjs` runs past 120 columns, so their notes read in an editor without scrolling
  (#886). Nothing they do changed.

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Added

- `@rulecad/fea/worker` runs the heavy solves in a Web Worker, so a page stays responsive while they work:
  `feaWorker()` gives `analyse`, and `statics`, `buckling`, `modes`, `sizing` and `layout` from `./frame` and
  `./layout`, each as a promise of what the package's own function gives, and `cancel()` and `close()` to stop the
  worker.
  The worker's module, `dist/worker.mjs`, is the package and all it imports in one file, made when the package is
  packed, so it loads as published, with no import map (a worker cannot use the page's); from a CDN as well. A
  refusal comes back as an error with its code. It needs Web Workers (a browser, Deno or Bun), not Node.
- `@rulecad/fea/codes` lists the worker's codes (`worker.cancelled`, `worker.failed` and the rest) with the rest.
- The package now ships that one built file, `dist/worker.mjs`, beside its sources.

Upgrading: nothing to change; existing imports are as they were. No check passes or fails differently, and no printed
size moves.

## 0.9.0: Finding codes listed with their meaning and fix; README examples run as written

### Added

- `@rulecad/fea/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. The sizing block writes out its
  table frame, and the layout block its tubes, so both run; their figures are the ones the comments gave. A test now
  runs every block (#431).

Upgrading: nothing to change; no printed size moves.

## 0.8.0: findings are typed with the kit's one Finding type, its level pass, info, warn or fail; every refusal carries a code, the field at fault and what it got, through one helper, refuse; The kit's shared geometry and small solves, as @rulecad/fea/geom

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/fea').Finding` (or `import type { Finding } from '@rulecad/fea'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

- Every refusal the package gave already (the frame's and sizing's, `fea.frame.*`, the layout's, `fea.layout.*`, and
  the solver's) now names its `field` and `got` too. The codes are: `fea.grid`, `fea.input`,
  `fea.solver`, `fea.stiffness`, `fea.load`, `fea.supports` (nothing held), `fea.unheld` (held, but not still),
  `fea.material`, `fea.density`, `fea.threads`, and the frame's and layout's own.
- A solve that finds the part not held still (the direct solver's and conjugate gradients') now throws with the code
  `fea.unheld`, the code `analyse` already gave for a part it found loose. A caller that reads that code (cad's motors
  say "it isn't held still"; flexures' bodies hand back `{ unheld: true }`) now meets these too, where before it met a
  plain Error.
- A NaN in a refusal reads `NaN, not a number` where it read `NaN`, and some messages read a little differently:
  match on `code` and `field`, not on the words.

Upgrading: nothing to do unless you matched refusals' words; read `e.code` and `e.field` instead. No figure the
package computes changes, so no printed size moves.

- fea.mjs, frame.mjs and layout.mjs take their small solves from it: the code is the code they had, moved, so every
  answer is the same to the last digit.

Upgrading: nothing to do. gears, frames, flexures, topopt and smooth now import `@rulecad/fea/geom`, so they need this
release of fea or a later one. No printed size moves.

### Added

- `refuse(code, text, { field, got, ...more })`, from the package's main entry: it throws an `Error` with the text as
  its message and `code` (such as `fea.grid`), `field` (the input at fault, such as `nx` or `material.E`) and `got`
  (what was given there) on it, so a program can tell what was refused without matching the words. `said(value)` writes
  a value as a refusal gives it back: `NaN, not a number` for NaN, `nothing` for a missing one, and at most 200
  characters of anything longer. `@rulecad/flexures` and `@rulecad/topopt` refuse through the same helper.
- Bad input to `grid`, `solve`, `analyse`, `cellStiffness`, `centreStress`, `vonMises`, `stress`, `surfaceStress`,
  `pattern`, `assemble`, `blockInverses`, `positions`, `besideHolds`, `thinShare`, `backendFor`, `groundStructure` and
  `elementMatrices` (null, an empty object, a NaN size, an array of the wrong length) is refused by name with a code,
  rather than met as JavaScript's own `TypeError` or solved into NaN. `grid` now refuses a NaN `nz` (null or 0 still
  makes a flat grid).

- A new path of the package, `@rulecad/fea/geom` (`geom.mjs`): the geometry and small solves the kit's libraries had
  each written for themselves, written once and tested on their own. Vectors in the plane and in space (`add2`,
  `sub2`, `scale2`, `dot2`, `cross2`, `norm2`, `unit2` and the same ending in 3), `bounds`, a loop's `signedArea`,
  `anticlockwise`, `pointInPolygon` (even-odd, so a loop inside another is a hole), `pointWhere` (inside, on an edge or
  outside), `rowCrossings` (where a row crosses a polygon, as a raster is filled), `pointSegmentDistance`,
  `segmentDistance`, and the small dense solves: `solve` (Gaussian elimination with partial pivoting, several
  right-hand sides, a band), `invert` (Gauss-Jordan), and `cholesky`, `choleskySolve` and `choleskyInverse`. Plain
  JavaScript with no dependencies, for browsers and Node alike.

## 0.7.0: odd grids padded for multigrid, so it no longer drops to the slow direct solve; frame sizing cut into named stages, and pattern and assemble typed and documented; threads backend smooths and fails cleanly

### Fixed

- Multigrid (`method: 'mg'`, the default in 3D) halves the grid at each level, and stopped at the first side it could
  not halve: a grid with an odd side was then solved directly as a whole, which was nearly all the work. A
  41 × 21 × 21 cantilever took 168.6 s and 854 MB, against 1.1 s and 155 MB at 40 × 20 × 20. `solve` now pads such a
  grid on its far sides with empty cells (no stiffness, no loads, every node only they touch held) to sides of a
  multiple of 2, 4 or 8, whichever is estimated quickest, and hands the answer back on the grid given: the same cells,
  so the same answer to the solver's tolerance. That cantilever now takes 1.7 s and 224 MB. `again()`, `springs` and
  `start` are carried onto the padded grid and back, so `analyse`'s stress, compliance and deflection are the grid's
  own, as before. A thin grid (a bar or plate a few cells through, 400 × 3 × 3) is quick to solve directly, so it is
  left as it was: padding it would make it many times slower.

- Multigrid with the threads backend (`@rulecad/fea/threads`) took more iterations than without it, and was slower on
  mid-size grids: the backend had no smoothing sweep, so multigrid fell back to damped Jacobi sweeps (12 iterations
  against 8 on a 20 × 10 × 10 cantilever, 13 against 9 at 40 × 20 × 20). It now has its own: symmetric Gauss-Seidel
  in colours, each colour shared over the threads, within one iteration of the plain backend's.
- A worker thread that stopped (out of memory, say) left the solve waiting for ever. A worker that fails, exits, or
  stops answering for 10 seconds now stops the solve with an `Error` with code `fea.thread`, naming the worker and
  what happened; the next solve starts new workers.
- Starting the threads took over a second (each worker read its first grid only after a second's wait): now about a
  fifth of one. Under `node -e`, the workers ran the command's script in place of their own and never answered: they
  are now started without the process's options.
- The workers kept the memory of the grids they had let go of, since a worker hardly ever collects its garbage: a 3D
  optimisation of 16 × 16 × 40 cells used 600 MB with threads against 233 MB without, and cad's bench bracket
  peaked at 2.8 GB. They now collect when they let one go (381 MB, and 317 MB for the bracket), and keep four grids,
  or three past a sixteenth of the machine's memory.

### Added

- `solve` gives `levels` with `mg`: how many grids its multigrid has, the given one first.
- `analyse` hands on the solver's `warning`: where multigrid still stops early, on a grid whose sides are all even but
  halve only once or twice (26 cells halves to 13), it names the grid it stopped at.

- `backendFor(grid)`, from `@rulecad/fea/threads`: the threads backend from 8,000 cells in 3D and 50,000 in 2D, plain
  JavaScript below, by size alone; the README gives the timings it was chosen from.
- A backend's operator may have `smooth(scale, fixed, r, x)`, a symmetric sweep multigrid smooths with: now in the
  documented backend type and the README, and checked by `backend-suite.mjs` (fixed unknowns left alone, symmetric,
  no more than one multigrid iteration over the reference). `blockInverses` gives the nodes' diagonal blocks inverted,
  for a backend's own sweep.

**Upgrading:** answers solved with the threads backend move in their last digits (within the solver's tolerance), as
its sweep is new; plain JavaScript's do not move. A grid under 4,096 nodes is now worked on the calling thread with
the threads backend too. No printed size moves.

### Changed

- The `warning` is given where the grid multigrid stops at is costly to solve directly (estimated at more than 2 or 3
  seconds), not wherever it has more than 12,000 unknowns: a thin grid with many unknowns but a narrow band, such as
  199 × 5 × 3, is solved directly in a fraction of a second and is no longer called slow.

**Upgrading:** a grid whose sides are all even is not padded, so its answers do not move at all. A grid with an odd
side solved with `mg` gives the same answer to the solver's tolerance (1e-9 of the load by default), much sooner, and
no longer gives the warning, unless it is thin, when it is solved as before. No printed size moves.

- `sizing` (from `@rulecad/fea/frame`) was one long function. It is now a short pipeline of named stages: reading the
  request, solving a design, the two searches (every design, or steps) and the explanation of the result. What each
  search passes over, and why, is written beside it. The answers are the same: every sizing case in
  the package's own tests, and a set of ties (choices of one weight, groups that help as much), give the same choices,
  totals, designs tried, governing limits and checks as before, which a test now holds them to.
- `pattern` and `assemble` (from `@rulecad/fea`), which build a grid's stiffness matrix in blocks for a backend of
  one's own, now have their types (a `MatrixPattern`, not `any`) and a place in the README, under Backends. They stay
  exported, as before.

**Upgrading:** nothing to change. Sizing chooses the same sections as before, so no printed size moves.

## 0.6.0: besideHolds, the cells beside a support or load, is exported; fea refuses bad tolerances, loose loaded pieces, zero cells and oversize layouts; material() reads a material in either spelling, and every model takes a rules material as it is

### Added

- `besideHolds(grid, fixed, force, within = 3)`: which cells lie beside a held node (1) or a loaded one (2), out to
  `within` mm and never under one ring of cells. Stress where a support or load acts on a few points reads higher the
  smaller the cells, so cad's analysis and topopt's stress limits judge a part away from these cells. It was cad's
  own; the rule is unchanged.
- Upgrading: nothing to do.

- `analyse()` returns `adrift`: per load, the share of the part's solid nodes on pieces not joined to anything held,
  or that moved without limit (0 when it is all held).
- The README's mesh table gives 3D its own column (a cantilever too stiff by 36%, 13%, 4.3% and 1.7% at 1, 2, 4 and
  8 cells through), and `analyse`'s documentation describes `thin` and `adrift`.

Upgrading: calls with a tolerance above 0.1, a cell side of 0 or below, a penalty below 1, or a load on a piece floating
free now throw where they returned numbers; give the value the message asks for, or join the piece to the part. A
layout on a very fine grid is refused sooner, with a new message. No printed size moves.

- `material()`: a material in the one shape every model reads. It takes `{ E, nu }`, a rule set's `{ modulus, poisson }`
  as `@rulecad/rules` gives them, or the rule set itself, and gives the values with both spellings set (issue #493). Two
  spellings that disagree are refused by name.
- `analyse`, `frame` (each element's material, by name or given), `sizing` (each choice's material, and the frame's
  own in its buckling check) and `layoutFrame` read their material through it, so a material from `@rulecad/rules`
  goes in as it is.
- Upgrading: nothing changes for a material given as `{ E, nu }`. No printed size moves.

### Changed

- `solve()` refuses a `tol` that is not a number above 0 and at most 0.1, and a `maxIter` that is not a whole number
  from 1, by name. At `tol: 1` or `tol: NaN` the iterative solvers used to stop before their first step and hand back
  every node at 0: a part infinitely stiff and free of stress. When a solve runs out of steps, the message now names
  the tolerance as a cause beside the supports.
- `analyse()` throws `fea.unheld` when a load acts on a piece not joined to anything held, naming the load and where
  it acts (the error carries `load` and `at`). A piece is loose when no cell stiffer than a millionth of solid joins it
  to a held node, or when it moved without limit. Before, unless over half the part was loose, it handed back a
  movement of billions of millimetres (or, for a light load on a stiff part, hundreds of metres) with no word. A loose piece carrying no load, such as a disc lying in a mechanism, is
  still solved as before.
- `grid()` refuses a cell side `h` that is not a number above 0, and `analyse()` a `penal` below 1, by name. Before,
  `h: 0` came out as "not held still", `h: -1` as a cell's stiffness below 0, and `penal: -3` made half-full cells
  8 times stiffer than solid ones.
- `nodeGrid()` (and `layout()` with a `grid`) refuses, at once, a grid whose nodes would make over two million
  candidate members within `reach`: they grow with the square of the nodes, and a fine pitch ran out of memory before
  the old cap of 20,000 nodes was reached. The message names the pitch and reach and gives a coarser pitch that fits.
  `nodeGrid(grid, { reach })` takes the reach for this. `groundStructure()` stops at the same two million.

## 0.5.0: A member's deflection limit can be held to its own bending

### Added

- `sizing`'s `limits.deflection` takes `held` on a member's limit: the distances from its start where it is held (mm).
  Its movement is then measured from the line through its movement at the first and last of them (or from its
  movement at the one, where there is one), so a short member hanging from a sagging one is held to its own bending,
  not to the other's sag. A `held` that is not a list of numbers is refused by name (`fea.frame.input`).

For someone upgrading: nothing changes unless you give `held`. No printed size moves.

## 0.4.0: the stress of each cell is worked out by the one von Mises formula; frame sizing refuses a choice without a strength or section modulus, and frames refuse keys they do not know; needs Node 22.13 or later, the version the kit is tested on; frame sizing can give each design its own end springs; frame sizing names the members its stress limit could not check, and refuses options it does not use

### Changed

- `stress()` now calls `vonMises()` rather than writing the same formula out again, so a fix to it is made in one
  place. The figures are the same, except that a stress so small that rounding made the sum under the square root a
  hair below zero now reads 0 rather than not-a-number. Two values the code never read are gone. No printed size
  moves, and nothing a design or a check does changes.

- @rulecad/fea now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and the
  tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30 April
  2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9 `cad`
  stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a design
  stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

### Fixed

- `sizing` with a stress limit passed over, without a word, any member whose material had no strength or whose section had no section modulus, and then called the lightest section good: a 5 mm bar at 96,000 MPa came back as meeting every limit. Now every choice a group may take is asked, before anything is solved, for a strength (its own material's, or the member's where it gives no material) and a section modulus (`cy` and `cz`, or `Wy` and `Wz`). One without is refused by name: `fea.frame.material` or `fea.frame.section`, with `choice` and `group`.
- `frame()`, `statics()`, `buckling()` and `modes()` took any key and ignored the ones they did not know, so `load:` for `loads:` gave a frame that did not move, which reads as perfectly stiff. A key that the model, an element, a load, `frame()`'s options or a solve's options do not have is now refused as `fea.frame.input`, naming the nearest key it has (`did you mean "loads"?`, and `suggest` on the error). `sizing` also refuses unknown keys in a load case (`cases`) and in a limit (`limits.stress`, `limits.buckling`, `limits.frequency`, each `limits.deflection`).

- `sizing(model, o)` with a stress limit passed over, without a word, every member outside the groups whose material
  has no strength or whose section has no section modulus (so no stress is read in it): a join's rigid link, a
  panel. The result read as if the whole frame had been held to the limit. It now returns `unchecked`, each such
  member once (by the member its pieces came from) with why: `{ member: 'join 3', why: 'no strength and no section
  modulus' }`. It is empty where every member was checked, and where there is no stress limit.
- `sizing` took an option, `bounds`, that nothing read: it is now refused by name, as any other option it does not
  take.
- A choice's keys were never checked, so a misspelt `mass` (`mas`) was passed over and the choice weighed from its
  density instead. A choice now takes `name`, `section`, `material`, `mass`, `cost` and `roll`, and may carry
  `profile` and `title` for the caller's own use (`profileChoices` in @rulecad/frames gives both); any other key is
  refused by name (`fea.frame.input`), with the nearest key it takes.

Upgrading: a call that passed `bounds`, or a choice with a key other than these, is now refused: take it out (it was
never read). Nothing else changes, and no printed size moves.

### Added

- `statics(model, o)`, `buckling(model, o)` and `modes(model, o)` say in their types that they take the solve's own options (`loads`, `gravity`, `masses`, `samples`, `count`) beside `shear`, as they always did.
- A frame's material says in its types that it takes `strength` (MPa), which sizing's stress limit reads.

Upgrading: a call that passes a key a frame does not use, or misspells one, now gets an error where it got a result; take the key out or spell it as the error says. Sizing with a stress limit now refuses a choice without a strength or section modulus: give each one, or leave the stress limit out. Results that were right before do not change, and no printed size moves.

- `sizing(model, o)` takes `ends`: a function of a design (each group's choice by name) that gives the element end
  springs that change with it, `{ [element id]: { a, b } }`. Each end given takes the place of the frame's own for
  that design; the ends it leaves out are kept. A join's stiffness follows the size of the beams it joins, so a
  frame of joined beams can now be sized with each section on its own join's spring rather than the drawn one's.
  It is asked once a design, of the frame alone: the other frames in a model list (the same frame joined other
  ways, its joins rigid) keep their ends. Refused by name (`fea.frame.input`): an `ends` that is not a function, or
  that returns anything but `{ [element id]: { a, b } }` naming elements of the frame.

Upgrading: nothing changes for a call without `ends`. No printed size moves.

## 0.3.0: the stress at a part's surface, and a warning where the grid is too coarse to read it

### Added

- `analyse()` returns `surface`: each solid cell's von Mises stress at the part's surface, beside `stress`. `stress` is read at each cell's centre, half a cell inside the part, so where the part bends it reads the peak stress low by about one cell's share of the member's depth: 27 to 30% low at the four cells through that the README recommends, 10% at ten. `surface` comes within 2% of beam theory from four cells through, in 2D and 3D. Read a part's strength from `surface`.
- `surfaceStress(g, u, modulus, nu, density)` gives the same reading for any solution, with each node's value as well as each cell's.
- `analyse()` returns `findings`: a warning (`fea.coarse-stress`, in the kit's shape `{ level, text, code, values, at, box }`) for each load whose peak stress is in a member under eight cells through, where even the surface reading can be a few percent out.
- The README's grid-fineness table now says how far each stress reading is out at each number of cells through the depth.

### Changed

- The package's tests compare a cantilever's tip with beam theory including shear (Timoshenko's), and no longer check a field (`converged`) that `solve` never returned.

Upgrading: nothing changes for existing results. `stress`, `u`, `compliance` and `deflection` keep their values; `surface` and `findings` are new. A check that judges strength from `stress` reads low: move it to `surface` (the kit's own checks move in the next release). No printed size changes.

## 0.2.14: motor reactions, racking and joins in frame sizing
### Added

- `frame().mechanisms`: for each freedom a held frame (`loose: 'hold'`) holds, the way the frame moves there with
  nothing resisting, as each node's six, so a caller can say how it moves (a portal tipping over out of its plane)
  rather than name a freedom at a node.
- `sizing({ fits })`: a function of each group's choice that lists what does not go together (a join one profile
  cannot make with another). Designs that do not fit are never solved; a group whose next lighter choice does not fit
  says so (`governs.limit: 'fit'`, with where and why); none fitting is refused (`fea.frame.fit`).
- `sizing` cases take their own `gravity` (a side push alone) and `limits` (the limits they are held to), and a
  deflection limit takes `cases`, the load cases it holds in: a racking sway held under a push alone.

## 0.2.13: frame layout optimisation
### Added

- `@rulecad/fea/layout`, a new entry: `layout(problem)` finds the least-volume pin-jointed frame that carries the
  loads to the supports, choosing members from every pair of candidate nodes (a ground structure) and giving each its
  area. It solves the plastic layout programme by an interior point method and adds members a few at a time where
  the solution's virtual strains say they would help (Gilbert and Tyas 2003), so it proves the least volume over
  every candidate while holding a small share of them. Several load cases share one set of areas; strengths may
  differ in tension and compression; a joint can be given a cost as a length of member (fewer, longer members);
  balls can be kept clear of nodes and members, or of nodes only (`through`, a wheel the stays straddle). Flat
  layouts (every node and load at z = 0) and layouts in space.
- `groundStructure(nodes)` (the candidates, less members through a third node) and `nodeGrid({ from, to, pitch })`.
- `layoutFrame(result, { material })`: the layout as a frame of beams with its load cases, for `sizing` to pick each
  member from tubes that can be bought. `layoutJoints(result, { material })`: each joint as a problem file for the
  voxel optimiser, the members as stubs carrying their forces in each case (the layout's, or the sized frame's).
- Refused by name (`fea.layout.input`, `node`, `support`, `load`, `strength`) before any maths, and
  `fea.layout.unstable` when the programme has no answer. A load may name its node by number, as nodes given as a list
  are named by place.
- The interior point method stops at a relative error of 1e-9 in equilibrium, the members' limits and the gap. Its
  factorisation drops a pivot only when it has cancelled to a 1e-13 share of its own row's diagonal, not of the
  largest: near the optimum the diagonal spans many orders, and the old test also dropped the sound small pivots of
  lightly loaded joints, so equilibrium stalled short of 1e-9 and some solvable problems in space with several cases
  were refused as unstable. As a last guard, a run that still stalls keeps its best point and answers if that point
  is within 1e-6.

## 0.2.11: frames held, sized and their modes said (Frames 3)

### Added

- `frame(model, { loose: 'hold' })` holds each way a frame could move that nothing resists and its loads do not push,
  names it in `frame().loose`, and refuses a solve whose loads would move the frame that way. The default is unchanged.
- Modes and buckling on a held frame count the held ways as free: a way the frame moves mass with nothing resisting is
  a 0 Hz mode marked `free`, and a frame its squeezed members lean further over tips at factor 0 (`tipped`).
- `sizing()`: the lightest section for each group of members that meets limits on deflection, stress, buckling and
  frequency in every load case, by trying every design where there are few, else by steps; each group says the limit
  that set it.
