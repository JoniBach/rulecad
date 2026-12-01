---
title: the virtual temperature sits with the solver
bump: patch
---
### Fixed

- `virtualTemperature`, which `model()` calls for `voids: 'prevented'`, and the two small rounding helpers the
  solver's refusals use, moved above the `// ---------- shapes from results ----------` line. Everything above that
  line decides the densities, and `@rulecad/cad` keeps an optimisation's densities by that code, so a change to the
  virtual temperature was not seen there and old densities were read.

For someone upgrading: nothing to do; the code is the same, only where it sits in the file. Results do not move.
