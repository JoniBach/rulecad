---
title: a belt's spans under a push
bump: minor
---
### Added

- `beltSpans(layout, { force })` gives a belt drive's two spans' tensions under a push along the travel, at their
  worst through it: the motor holds the pulley, so span a changes by F b / (a + b) and span b by F a / (a + b), the
  short one taking the most. It says where the carriage is then, which span, both lengths, its share and whether both
  stay between the belt's least static and rated tension. cad's `belt.tension` reads it.

### Fixed

- The README's row for the spans under a push gave T ∓ F / 2, which holds only with the two spans equal; it now gives
  the share by the spans' lengths. No printed size moves.
