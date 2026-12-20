---
title: cad check knows kPa and Pa as units
bump: patch
---

### Fixed

- A design variable in `kPa` or `Pa` was warned of as "not a unit cad knows (did you mean MPa?)" and read as a plain
  number, though the unit check now holds both as stresses of their own size (a sum mixing them with MPa is listed).
  They are now known, as `GPa` already was. No printed size moves.
