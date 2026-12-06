---
title: Stricter classes for tweak ranges and rule sets
bump: minor
---

### Changed

- An interface variable's tweak range that loses values (3 to 6 becomes 4 to 5, or 3 to 6 moves to 4 to 7) is now a
  major change, as a part made at a value the range no longer takes may not fit; one that only gains values is minor.
  A tweak range that is not interface stays a patch. Each reason gives the range before and after. The ends are
  compared as numbers, and an end that is not a plain number counts as values lost.
- `compare()` now reads `uses`: a rule set added to it is minor (`now uses rule set mx`), and one dropped from it is a
  patch (`no longer uses rule set mx`). A rule set dropped with nothing else changed used to give no change at all.

For someone upgrading: some releases that were patches are now minor or major, so the bump suggested is bigger. No
printed size moves.
