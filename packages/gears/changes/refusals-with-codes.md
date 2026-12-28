---
title: every refusal carries a code, the field and the value
bump: minor
---

### Added

- **Every refusal carries a code.** What a function refuses now carries a `code`, the `field` refused and the value it
  `got`. The words are the same (#1002).
  - `gears.input`: a parameter missing, out of its range or not one of its names.
  - `gears.fit`: sound parameters that make no gear, pair or gearbox together, as teeth that would be undercut.
  - `gears.kind`: not a gear's model, or a gear of a kind the function does not take.
  - `gears.grid`: `toothStress` given too few cells to load the tooth.

### Changed

- A function handed nothing where it reads a gear or its options (`bevelMesh(a)`, `mesh(a, b, null)`) refuses it by name
  with `gears.input`. It stopped with a JavaScript error, such as "Cannot read properties of undefined". `lewisFactor`
  refuses what is not a number of teeth in the same way.
- `spur`, `internal` and `rack` given no module refuse the module. They refused the chamfer, which is worked out from it.
- `bevelMesh` given a second gear with no teeth refuses its `teeth`. It refused `mate`, which nobody gave.

Upgrading: nothing to do. If your code tells one of these errors by its words, use its `code`.

### Printed sizes that moved

- None.
