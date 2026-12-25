---
title: a Poisson's ratio outside -1 to 0.5 is refused by name
bump: patch
---

### Fixed

- A material whose Poisson's ratio `nu` (a rule set's `poisson`) is 0.5 or more, or -1 or less, is refused in a plain
  sentence, code `topopt.material`, as `@rulecad/fea` refuses it. Any number was taken before: a solid's stiffness
  cannot be worked out there, so the run failed deep inside the solver or gave nonsense.

Upgrading: a design with such a `nu` now stops with that sentence; give the material's own figure, about 0.35 for
printed plastics. Every other design gives the same answer, and no printed size moves.
