---
title: A check says which estimate to test first, and how many its design rests on beside the count of passes
bump: minor
---

### Added

- **A check's last lines say what to test first.** Where a design rests on estimates, the line above the tally names
  the riskiest, what it decides and the small test piece to print: the kit's coupon that measures it, where there is
  one. `refs.first` of `rules.estimate` has the same as data.
- The tally says beside the passes what they rest on: `11 pass (the design rests on 1 estimate), 1 note, 1 warning`.

### Changed

- **`rules.estimate` names the riskiest three first and counts the rest**, with the command that lists them all. It
  named every one in the order they were read. A snap or a catch comes first, then another fit, then a strength or a
  load, then the rest. `refs.rules` still holds every one, and the exit code is as it was.

No printed size moves.
