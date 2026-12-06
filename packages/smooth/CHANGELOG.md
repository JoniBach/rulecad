# Changelog: @rulecad/smooth

What changed in each release, for someone upgrading a workspace. Releases before this file was started are
described in their pull requests on GitHub.

## 0.4.0: smooth keeps fill copper clear of other nets, and refuses tracks it cannot read

### Fixed

- `finishCircuit` now keeps the board's clearance when it lays copper across an acute corner. Before, fill copper was
  laid with no clearance check at all, so it could touch a pad of another net and still be counted as filled. A corner
  with no room for a fill is now listed in `left` ("no room across the corner"), as any other corner it can't finish.
  `@rulecad/pcb`'s design checks caught most such fills and took them away again; a fill that came closer than the
  board's clearance but not close enough for those checks to see is now left out too, and that corner listed.
  `unfinished()` counts the same corners as before. No printed size moves.
- `smooth()` now keeps an obstacle's own `clear` however large it is. Before, an obstacle with a `clear` over about
  1 mm could be missed, and a track straightened too close to it.
- A square exit redrawn by `finishCircuit` where it replaces no earlier copper must now keep the full clearance too.

### Changed

- `smooth()` checks what it is given and refuses, with an error naming the track and point, a track point with no
  width or a width that isn't a number above 0, a point with no layer, a point given as a pair `[x, y]`, a clearance or
  edge that isn't a number of mm (0 or more), an obstacle with no shape it can read or a `clear` that isn't a number,
  and tracks or obstacles that aren't lists. Before, these were smoothed as if nothing were in the way, which could
  run a track straight through a pad. `smoothCircuit()` refuses a board that isn't a list of Circuit JSON elements.
  If you call `smooth()` yourself and it now throws, give each point its width and layer.

### Added

- A point with `x` and `y` but no `route_type` is now read as a wire point, so plain `{ x, y, width, layer }` routes
  are smoothed. Before, they came back unchanged with no error. The README now says which point format `smooth()`
  reads and what it returns, with an example you can run.

## 0.3.0: unused names removed; needs Node 22.13 or later, the version the kit is tested on

### Changed

- An unused import and parameter are gone. No printed size moves, and nothing a design or a check does changes.

- @rulecad/smooth now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.2.2: no import loops (#278)

### Fixed

- Loaders without cycle support, such as the JSCAD web app's, now load this package. Its modules imported each other
  in a loop (issue #278): Node links such a loop and runs it, but a loader that caches a module only once it has run
  loads it again and again until the stack runs out (`RangeError: Maximum call stack size exceeded / failed loading
  module ...`).
- The code `finish.mjs` builds on moved from `smooth.mjs` to a new `core.mjs`. `smooth.mjs` now only re-exports. Every
  export keeps its name and behaviour.
