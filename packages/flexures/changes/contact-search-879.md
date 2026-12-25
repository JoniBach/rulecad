---
title: a lamina's physics is solved in a fraction of the time
bump: patch
---
### Changed

- `lamina`'s physics, and the shot above all, is solved several times faster (#879). At every step it looked at every
  point of every outline, and at every piece of a flexure from every one of its nodes, to find what touches what; it
  now passes over whatever is far off at one look. A step of `equilibrium` that is tried again with more damping no
  longer reads the whole stiffness afresh for each try. The forces, strains and findings are the same to the last
  digit, and no printed size moves.
