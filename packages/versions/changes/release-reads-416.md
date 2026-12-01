---
title: compare() counts the other files a design read
bump: minor
---
### Added

- A snapshot may carry `reads`, the text of each other file the design read (a helper its code imports, a rule set its
  fixings read), by path, `null` where it isn't there. `compare()` counts each one changed, added, gone or no longer
  read as a patch, said by its path (`rules/m3.json changed`, `now reads rules/m3.json`). Snapshots without `reads`
  compare as before.

For someone upgrading: nothing changes unless you pass `reads`.
