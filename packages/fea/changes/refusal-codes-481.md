---
title: every refusal carries a code, the field at fault and what it got, through one helper, refuse
bump: minor
---

### Added

- `refuse(code, text, { field, got, ...more })`, from the package's main entry: it throws an `Error` with the text as
  its message and `code` (such as `fea.grid`), `field` (the input at fault, such as `nx` or `material.E`) and `got`
  (what was given there) on it, so a program can tell what was refused without matching the words. `said(value)` writes
  a value as a refusal gives it back: `NaN, not a number` for NaN, `nothing` for a missing one, and at most 200
  characters of anything longer. `@rulecad/flexures` and `@rulecad/topopt` refuse through the same helper.
- Bad input to `grid`, `solve`, `analyse`, `cellStiffness`, `centreStress`, `vonMises`, `stress`, `surfaceStress`,
  `pattern`, `assemble`, `blockInverses`, `positions`, `besideHolds`, `thinShare`, `backendFor`, `groundStructure` and
  `elementMatrices` (null, an empty object, a NaN size, an array of the wrong length) is refused by name with a code,
  rather than met as JavaScript's own `TypeError` or solved into NaN. `grid` now refuses a NaN `nz` (null or 0 still
  makes a flat grid).

### Changed

- Every refusal the package gave already (the frame's and sizing's, `fea.frame.*`, the layout's, `fea.layout.*`, and
  the solver's) now names its `field` and `got` too. The codes are: `fea.grid`, `fea.input`,
  `fea.solver`, `fea.stiffness`, `fea.load`, `fea.supports` (nothing held), `fea.unheld` (held, but not still),
  `fea.material`, `fea.density`, `fea.threads`, and the frame's and layout's own.
- A solve that finds the part not held still (the direct solver's and conjugate gradients') now throws with the code
  `fea.unheld`, the code `analyse` already gave for a part it found loose. A caller that reads that code (cad's motors
  say "it isn't held still"; flexures' bodies hand back `{ unheld: true }`) now meets these too, where before it met a
  plain Error.
- A NaN in a refusal reads `NaN, not a number` where it read `NaN`, and some messages read a little differently:
  match on `code` and `field`, not on the words.

Upgrading: nothing to do unless you matched refusals' words; read `e.code` and `e.field` instead. No figure the
package computes changes, so no printed size moves.
