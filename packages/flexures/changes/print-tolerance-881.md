---
title: the split-tooth gear drawn to the print tolerance
bump: patch
---
### Changed

- `splitToothGear` draws its teeth to 0.01 mm of the true ones, as the gears of `@rulecad/gears` are, where it took the
  fine outline its stiffness is read off. One of 24 teeth, module 2, goes from 8,252 polygons to 6,332 and builds in
  about half the time. `splitToothGearModel` still reads the fine outline, so its figures are the same (#881).

### Printed sizes that moved

- The split-tooth gear's flanks, by 0.01 mm at most: finer than a printer holds.
