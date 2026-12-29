---
title: every refusal carries a code, the field and the value
bump: minor
---

### Added

- **Every refusal carries a code.** What a function refuses now carries a `code`, the `field` refused and the value it
  `got`, and the README says how to read them. The words of a refusal it already made are the same but where a line
  below says otherwise (#1002).
  - `motors.input`: a value missing, not a number, out of its range or not one of its words.
  - `motors.fit`: sound values that do not go together, as a screw of another thread than the motor's holes.
  - `motors.name`: a motor, a driver, a screw or a figure there is none of.
  - `motors.kind`: not a motor's or a driver's model, or a motor of a type the function does not take.
  - `motors.figure`: a sum that needs a figure this motor does not have.

### Changed

- A wrong value inside an argument is refused by its name, such as `m.mount.holes[0]` or `printer.fit`. It stopped with
  a JavaScript error, such as "Cannot read properties of undefined", or was answered with a figure that is not a number.
- These were answered and are now refused: a figure of your own motor's rule set that is not a number or is below 0
  (`boss_offset` may be below 0); a counterbore's `recess` that is not 0 or more; a supply's current or a margin in
  `powerBudget` that is not 0 or more; a `torqueCurve` with no width or height above 0; a figure `performance` reads
  that has no value; and `boreModel` for a motor with no shaft length, which gave a grip that was not a number.
- Four refusals name what is wrong where they named something else: a plate too thin for its counterbores names the plate
  (it said `counterbore: length`), a mount hole with no place names the hole (it said `counterbore: at`), a model with no
  shaft names the shaft (it said `shaft is a size`), and a part of `powerBudget` that is no part names the part (it said
  `undefined: give watts`).
- A shaft that is wider across its flat than it is round is refused by `motor` and `motorParts` with both sizes. It said
  "the given geometry cannot be empty".

Upgrading: nothing to do where your motors' figures are numbers. If your code tells one of these errors by its words,
use its `code`.

### Fixed

- `mount` draws the mount of a motor whose boss is no wider than the shaft's hole, printed with the motor's face on the
  bed. There is nothing over such a boss's pocket to roof. It stopped with "height must be greater then zero".

### Printed sizes that moved

- None.
