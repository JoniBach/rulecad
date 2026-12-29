---
title: The mixes of the loads on joints, as sums of a few loads
bump: minor
---

### Added

- The frame model's `summed(cases)` gives its cases as sums of parts: each pose's weights, and each load on a joint
  once. `@rulecad/fea`'s `sizing` and `combine` take them so.

### Changed

- The model's `mixes` holds every mix of the loads on joints up to 256 a pose (eight loads), in place of 16 (four
  loads). Past that it still holds them all one way and all the other, and `mixesLeftOut` says so.

No printed size moves.
