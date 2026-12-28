---
title: splitToothGear passes on the code of what the gear refused
bump: minor
---

### Changed

- `splitToothGear` and `splitToothGearModel` draw their teeth with `@rulecad/gears`. What gears refuses in them (too few
  teeth, a pressure angle out of range) now comes with gears' own `code`, `field` and value `got`: `gears.input` or
  `gears.fit`. It came as `gear.input`, with no value, and with the first word of the message as its field. The words are
  the same (#1002).
- What the package's own `seal` refuses carries a code, `shapes.input`, as `@rulecad/shapes`' does: the two are the same
  file.

Upgrading: if your code looks for `gear.input` from a split tooth gear, look for `gears.input` and `gears.fit` too.

### Printed sizes that moved

- None.
