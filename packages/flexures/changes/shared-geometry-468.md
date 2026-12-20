---
title: One size check, one module of outlines, and the shared geometry and solves in flexures
bump: patch
---

### Changed

- Every model that checks a size refuses one of 0 or less (or not a number) alike: code `flexure.size`, saying the
  model, the size and what it is, as `curvedCellModel: thickness is each beam's thickness, a size above 0 (got 0)`.
  The curved-beam cell, the tube and cone four-bars, the kirigami necks and sheet, the lattice cells and blocks and the
  gripper's jaws each had a copy of their own, with codes `cell.size`, `developable.size`, `kirigami.size` and
  `lattice.size` (and none, for the gripper's); the linkages, amplifiers, bistables, clicks, elements and gear teeth,
  which shared one, gave no code. A lattice block's fillet below 0 is now `lattice.fillet`. A gap between a curved
  cell's beams of Infinity is now refused, as every other size is. `neckFE`'s grid cell (`h`), a share and not a size,
  is still refused with `kirigami.size`.
- A beam's outline, the pad at its end, a rectangle and an outline turned anticlockwise are written once
  (`outline.mjs`); `beamOutline` is still exported from bistables.mjs. The flooded lamina's fillets and a folding
  sheet's panels and lands are turned anticlockwise by the shared `anticlockwise`. The even-odd point in a polygon test, the fills
  of a raster row by row, the distances to segments and the small dense solves (the beam solver's banded elimination,
  the out-of-plane solve, the spiral spring's three by three) are the kit's shared ones (`@rulecad/fea/geom`).
- The answers are the same but for the last digit in a few places: a spiral spring's stiffness (6.158570823494593 N·mm
  a radian now reads 6.158570823494591, solved by elimination where it was by Cramer's rule) and a tensural bistable's
  least clearance over its swing (0.9330477463361365 mm now 0.9330477463361366). A lamina's kept stages, its physics
  and finite elements, are the same to the last digit.

Upgrading: a design that read a size refusal's code (`cell.size`, `developable.size`, `kirigami.size`,
`lattice.size`) reads `flexure.size` now; a message matched by its words reads the same but for the code no longer
written before it and "a size above 0" without "mm". Needs the release of @rulecad/fea that has `@rulecad/fea/geom`.
No printed size moves.
