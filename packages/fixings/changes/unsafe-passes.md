---
title: a snap pin's friction is checked before a pull rests on it
bump: minor
---

### Added

- `pinModel` warns with a new finding, `pin.friction`, when a snap pin's friction is past the 0.6 printed plastic reaches
  on itself. Its forces may then read high. The limit is the same as a snap hook's in `@rulecad/flexures`.

### Changed

- **`pinModel` and `snapPinModel` refuse a friction that is not a number of 0 or more** (`fixings.input`, field
  `friction`). NaN, -1 and the text `'0.5'` were taken. If yours is refused, give a number, or leave it out for 0.3. A
  friction of `null` is now one not given in both; `snapPinModel` took it as 0 (#1003).

### Fixed

- **A pull on a snap pin that passed may now warn.** With a friction of NaN, the pin was said to hold for good with "a
  square back", and `pin.strength` passed a pull of 100 N on a pin that holds 26.5 N.
- Where friction alone holds the barb (the friction times the tangent of the back's angle is 1 or more), `pin.snap` says
  so, and `pin.strength` warns that the pull is not judged. It passed it on the pin's own strength. `pull` in the model
  is then `null`. Give a friction measured on the print, or a square back (`back: 90`), which passes as it did.
- A lead that no push clicks in is said to be one, not "Infinity N to push in".

### Printed sizes that moved

- None.
