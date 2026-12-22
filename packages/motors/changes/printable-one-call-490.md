---
title: A motor by its catalogue name everywhere; printable(model, printer); torqueCurve
bump: minor
---

### Added

- Every function that takes a motor's model (`motor`, `motorParts`, `mountModel`, `mount`, `boreModel`, `bore`,
  `printable`, `performance`, and the diagram's `torqueCurve`) takes its name in the catalogue too, as fixings takes a
  thread by name: `mountModel('nema17', { plate: 4 })` is `mountModel(motorModel('nema17'), { plate: 4 })`. A name not
  in the catalogue is refused as `motorModel` refuses it (#490).

### Changed

- `printable(model, printer)` takes a printer second, as every library's does; a motor fails on any printer, so it is
  not read (one that is not an object is refused).
- `@rulecad/motors/diagram`'s `curve` is now `torqueCurve`: @rulecad/flexures' `curve` draws a curved flexure.

Upgrading: `curve` still works for one more release; move to `torqueCurve`. No printed size moves.
