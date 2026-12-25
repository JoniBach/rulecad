---
title: a Poisson's ratio outside -1 to 0.5 is refused by name
bump: minor
---

### Changed

- A flat (2D) design whose material's Poisson's ratio `nu` (a rule set's `poisson`) is exactly 0.5, a rubber's, is
  refused, as `@rulecad/fea`'s `analyse` refuses it. It was taken before, and solved. Give a figure just under, such as
  0.499: the answer is all but the same.

### Fixed

- A `nu` of 0.5 or more in a solid design, above 0.5 in a flat one, or -1 or less in either, is refused as the design
  is read (`discretise`), in a plain sentence with code `topopt.material`, in the words `analyse` uses. `discretise`
  took any number before, and the run then stopped inside the solver, with a message that named one of its functions.

Upgrading: a design with such a `nu` now stops with that sentence; give the material's own figure, about 0.35 for
printed plastics. Every other design gives the same answer, and no printed size moves.
