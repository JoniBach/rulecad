---
title: bad input refused by name, evaluate gives its penalty, surfaces without slivers
bump: minor
---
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

### Added

- `model().evaluate()` returns `penalty` (what kept material nothing holds up costs, with a build direction and keep
  regions; 0 otherwise), its gradient `dpenalty`, and `dcompliance`, the compliance's own gradient. `dc` is documented
  as what it always was: the gradient of the compliance plus the penalty, the penalty's weight held at its value at x.
  An optimiser of your own that took `dc` for the compliance's gradient can use `dcompliance`. `dc` itself is unchanged.
- The README gives each example's time and memory (the 3D one: about 1.6 s a step, 3 to 7 minutes).

For someone upgrading through `cad`: the change to the solver's code makes cad optimise each kept result again once
(cad keeps densities by topopt's code), and the change to `surface` redraws kept shapes once. The densities found are
the same.
