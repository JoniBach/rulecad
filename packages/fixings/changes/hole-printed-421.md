---
title: holeModel and hole take printed: false, for a part that is not printed
bump: minor
---
### Added

- `holeModel` and `hole` take `printed: false` for a part that is not printed (a reference, such as a bought circuit
  board drilled by its maker): the hole is drawn to its rule's figure as it stands, with no printer hole compensation,
  and its finding says so. An M2.5 clearance hole is then 2.9 mm (`m2_5.clearance`) instead of 3.0 mm. Any other value
  than true or false is refused.

For someone upgrading: nothing changes unless you pass `printed: false`; no printed size moves.
