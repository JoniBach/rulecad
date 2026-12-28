---
title: snapPinModel refuses a friction that is not a number
bump: minor
---

### Changed

- `snapPinModel`, passed on from `@rulecad/fixings`, refuses a friction that is not a number of 0 or more. NaN gave forces
  of NaN and a pin said to hold for good. If yours is refused, give a number, or leave it out for 0.3 (#1003).

### Printed sizes that moved

- None.
