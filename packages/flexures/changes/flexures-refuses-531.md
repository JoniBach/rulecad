---
title: flexure models refuse a missing size, a safety factor under 1 and impossible geometry by name, where they gave NaN
bump: minor
---

### Changed

- A flexure model given a size left out or misspelt now stops with a message naming the model and the size, where it
  gave NaN: `leafModel({ length: 40, thick: 1, width: 8 }, pla)` says "leafModel: thickness is needed, a size in mm
  above 0 (got nothing)". NaN compares false with every limit, so a check on a NaN stiffness or strain passed. This holds
  for every model the package exports, and for the shapes too, which fell through to a drawing error ("center must be
  an array" or "wrong number of arguments"). A design that is not an object (`null`, say) and a model given no material
  are refused by name the same way, where several crashed with a TypeError: `butterflyPivot(null)`, `rollingJoint(null)`,
  `miuraModel(null)`, `letArray(null)` among them. A serpentine or wave spring with 0 turns, which gave an infinite
  stiffness, is refused.
  **Upgrading:** a design that passed a size under another name, or left one out, now stops: give the size the message
  names. Designs that gave every size answer as before; no printed size moves.
- `flexureMaterial(rules, { safety })` refuses a safety factor under 1. A factor of 0 made the strain limit infinite,
  which passed every strain check (`lamina.strain`, `lamina.stop`, `lamina.peak`, `lamina.beams` among them), and one
  below 0 made a limit no flexure could meet.
- Geometry that cannot be is refused: `contactLeafModel` with its stop at or past the leaf's tip (it answered a second
  rate from an overhang below 0), and `notchHingeModel` with a neck as thick as its two notches together (twice the
  radius) or thicker.
- `elastica` checks its leaf and material like the models, refuses a force below 0 or not a number (it answered a
  travel below 0), and follows a leaf only as far as its sums hold: a travel of up to 0.85 of the length and a force of
  up to 30 EI / L². A travel of 0.9 of the length took 15 s and answered a force of 10³⁰⁶ N; a force past 32 EI / L²
  answered a travel below 0. Both are refused with the most it takes.
- `printable` needs a thickness and a width, where it printed "undefined mm thick is NaN lines".
- A slip clutch given a friction past 0.6 warns (`clutch.friction`): printed plastic on itself is 0.2 to 0.6, so slip
  torques worked out at more may read high.
- Every message prints the value it got as it is: NaN as NaN and Infinity as Infinity, where they read "got null", and
  a value left out as "got nothing", where it read "got undefined". `said(value)` is that, for a message of your own.
- A refusal names the model asked for: `xyThetaStageModel` named `xyStageModel`, `letArrayModel` named `letJointModel`,
  `balancedCellModel` named `curvedCellModel`, `kreslingTubeModel` named `kreslingModel` and `splitToothGearModel`
  named `gearModel`.

### Added

- `need(what, sizes, material, required)` takes the list of sizes a model cannot do without, and refuses a missing
  material where the model reads one; `need(what, sizes, required)` checks sizes alone. `said(value)` shows a value as
  the messages do.

### Fixed

- `forceGaugeModel` given a density drew its gauge for the grams by working out the gauge's sums a second time, which
  doubled its run time (2.7 s to 5.4 s): it now draws it from the sums it has.
