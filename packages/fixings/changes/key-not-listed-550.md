---
title: a key the hexkey set does not list is named
bump: patch
---
### Fixed

- The joint check (`@rulecad/fixings/check`) follows a hex key to a screw's head with the key's width and long arm
  from the `hexkey` rule set. For a key of a size the set does not list (a 0.7, 0.9 or 1.3 mm key, or any inch key)
  it took the long arm of the next listed size up and a width worked out from the key's flats, and gave no sign that
  these were not the key's own figures. A screw's `access.tool` now has `nearest`, the listed size whose long arm was
  taken, where that is so; a key the set lists has none, and its figures are unchanged.

Upgrading: nothing to change. No figure, verdict or printed size moves.
