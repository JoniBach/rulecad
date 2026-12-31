# Changelog: @rulecad/smooth

What changed in each release, for someone upgrading a workspace. Releases before this file was started are
described in their pull requests on GitHub.

## 0.4.6: follows @rulecad/fea 0.11.0

### Changed

- Takes @rulecad/fea 0.11.0.

## 0.4.5: every export described; homepage on the docs site; a written stability policy

### Fixed

- `distance`, `copperOf`, `netsOf` and `padShape` say what they are in their JSDoc. Every export now has a sentence of
  its own on the package's new reference page on the docs site (jonibach.github.io/rulecad/docs/reference/), read from
  its JSDoc, and in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/smooth/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

## 0.4.4: README examples run as written; finishCircuit() is typed with its clearance option

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. The Circuit JSON block, which
  needs a routed board, is marked not to be run; the block after it runs. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

- `finishCircuit()` has types for what it takes and gives, its `clearance` (copper to copper, mm) among them: the
  option had no type, so the published types failed to compile in a strict TypeScript project.

For someone upgrading: nothing changes in what the package does.

## 0.4.3: The README says why its first example is not run in a browser

### Changed

- The README's first example needs a routed board's Circuit JSON, so it carries a comment saying the repository's
  browser test does not run it. Nothing in the package's code changed, and no printed size moves.

## 0.4.2: smooth takes its geometry from @rulecad/fea/geom

### Changed

- Whether a point is inside the board's outline, the distance from a point to a segment and between two segments are
  the kit's shared ones (`@rulecad/fea/geom`), where smooth had copies of its own. The same tracks as before; a point
  exactly on a slanted edge of the board's outline may read the other way, a rounding apart.

Upgrading: smooth now depends on @rulecad/fea (no dependencies of its own), for its geometry. No printed size moves.

## 0.4.1: The finish squares more exits and fills more corners where tracks are crowded

### Fixed

- `finishCircuit` left the thin-picro module with 4 tracks leaving a pad at an angle and 3 to 6 acute corners, so its
  check failed. It now finishes them:
  - a track whose straight square exit has no room crosses over at 45° to the line it carries on along (a dog-leg);
  - where there is no room from the middle of the pad's edge, the track leaves from further along it, its copper still
    inside the pad's width;
  - a short track between two pads leaves both square (the second end used to undo the first);
  - a piece across an acute corner may come as near to something as the two tracks it joins already do (it lies
    between them): a corner beside tracks packed a hair under the clearance is filled;
  - two tracks of a net that leave one point side by side are drawn as one piece of copper as far as they go together,
    and the corner where they part is filled; two that lie along each other, never half a track apart, are no corner.
    Where the track moved is the wider of the two, its copper along the other reaches past the other's edge by half the
    difference in their widths, and that part is not checked for clearance (on the thin-picro module, 2 thousandths of
    a millimetre nearer a via than the copper already there).
- A clearance met to within a millionth of a millimetre counts as met (coordinates read from a board file carry
  rounding).

Upgrading: a board with `finish: true` (or `smooth: true`) may come out with some tracks redrawn where they used to be
left, so its copper can differ from the last build. No printed size moves.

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
