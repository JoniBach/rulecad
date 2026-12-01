---
title: a belt guide's line and tensioner checks come from @rulecad/frames
bump: patch
---
### Changed

- `belt.line` and `belt.tensioner` are now the checks `@rulecad/frames`'s `beltLayout` makes itself, reported as
  they were, with the same words and verdicts; `belt.tension` stays cad's own, with the carriage's push and weight on
  the belt.

### Fixed

- A belt guide with a tension past the belt's breaking strength (556 N for `gt2-belt-6`) is now refused by name, where
  `cad check` used to run until it ran out of memory.

For someone upgrading: nothing changes for a belt guide within the belt's range. No printed size moves.
