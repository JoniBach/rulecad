---
title: a mechanism that barely moves says so, and the plain mechanism mode's objective is scaled
bump: patch
---

### Fixed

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
