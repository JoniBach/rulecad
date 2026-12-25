---
title: a key the hexkey set does not list is named, and the check's angles are in deg
bump: patch
---
### Fixed

- The joint check (`@rulecad/fixings/check`) follows a hex key to a screw's head with the key's width and long arm
  from the `hexkey` rule set. For a key of a size the set does not list (a 0.7, 0.9 or 1.3 mm key, or any inch key)
  it took the long arm of the next listed size up and a width worked out from the key's flats, and gave no sign that
  these were not the key's own figures. A screw's `access.tool` now has `reachKey`, the listed size whose long arm was
  taken, where that is so; a key the set lists has none, and its figures are unchanged.

### Changed

- Two working figures of the joint check, `FASTEN.square` and `FASTEN.countersink`, give their unit as `deg`, as the
  rule sets write an angle; they gave `°`. The figures are the same.

Upgrading: nothing to change, unless a program of yours compares these two units as text. No figure, verdict or printed size moves.
