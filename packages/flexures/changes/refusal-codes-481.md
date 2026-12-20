---
title: every refusal carries a code, the field at fault and what it got; the sheet, tube and lattice models give their findings
bump: minor
---

### Added

- `latticeBlockModel`, `rotatingSquaresModel`, `tubeFourBarModel` and `coneFourBarModel` take options as a third
  argument, `{ printer }`, and give their findings with the model, as the catalogue's models do: the strain and
  buckling checks always, the print checks (lines, layers, gaps, overhang) when a printer is given.
- Bad input to `beamSystem`, `equilibrium`, `energyOf`, `fixedLoads`, `shapeOf`, `snapCurve`, `combine`, `place`,
  `report`, `lamina`, `meander` and the internal `beamProfile` (null, a system with no bodies or beams, a state of
  the wrong length) is refused by name with a code, rather than met as JavaScript's own `TypeError`.

### Changed

- Every refusal goes through `@rulecad/fea`'s one helper, `refuse`: the `Error` it throws carries `code` (such as
  `flexure.size`, `flexure.count`, `flexure.material`, `lattice.angle`, `kirigami.radius`, `fold.thickness`,
  `lamina.joint`), `field` (the size or option at fault, such as `width`, `material.strainLimit` or `printer.line`)
  and `got` (what was given there). Before, most of the package's refusals were plain Errors with only words.
  The package's own refusal helpers (in core, cells, developable, kirigami, lattices, origami, folding and synth) are
  gone; origami and folding throw as before.
- Messages no longer begin with their code: `kirigami.radius: neckHingeModel: …` now reads `neckHingeModel: …`, the
  code being on the error. A NaN reads `NaN, not a number` where it read `NaN`, a value given back is cut at 200
  characters, and some messages read a little differently. `said` is now `@rulecad/fea`'s, passed on.
- `latticeFindings`, `kirigamiFindings`, `tubeFourBarFindings` and `coneFourBarFindings` are now thin wrappers over the
  models' findings, and are deprecated: they stay for one release.

Upgrading: if you matched a refusal's words, or its leading code, read `e.code` and `e.field` instead. If you called
one of the four `*Findings`, pass `{ printer }` to its model and read the model's `findings`. No size the package
works out changes, so no printed size moves.
