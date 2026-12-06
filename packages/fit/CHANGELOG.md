# Changelog: @rulecad/fit

## 0.5.2: follows @rulecad/printcheck 0.6.0

### Changed

- Takes @rulecad/printcheck 0.6.0.

## 0.5.1: follows @rulecad/printcheck 0.5.0

### Changed

- Takes @rulecad/printcheck 0.5.0.

## 0.5.0: needs Node 22.13 or later, the version the kit is tested on

### Changed

- @rulecad/fit now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and the
  tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30 April
  2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9 `cad`
  stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a design
  stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.4.1: overlaps between solids that share face planes are found

### Fixed

- `overlapAt` and `closestAt` missed solids that run into each other while sharing face planes: two boxes side by side on one plane, half into each other; a part placed twice; a bar flush with the top and bottom of a block. Their edges lie in each other's faces and their corners on each other's surface, so neither of the old tests fired and they read as merely touching. A third test now looks at a point just inside each face of one solid (a thousandth of a millimetre in, or less on small faces) and asks whether it is inside the other. Faces that only touch are still not an overlap. If you upgrade, pairs like these now say `overlap: true`; `overlapAt` takes a little longer on pairs that touch. No printed size changes.
- The README now says what the gap measures (corners to faces and edges to edges) and describes `inside` and `distanceToFace`.

