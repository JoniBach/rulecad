---
title: powerBudget says what duty does, and setting() and refusals name what is wrong
bump: patch
---

### Fixed

- `powerBudget` sizes the supply for every part drawing at once, as before, and now says so: its result gives `average`,
  the watts by each part's duty, and the `power.supply` finding adds that average beside the whole when a duty brings it
  down. A duty outside 0 to 1, or not a number, is refused by name.
- `setting()` with no driver, or something that is not one, is refused by name (it was a TypeError).
- A refusal shows NaN and Infinity as themselves, not as null.
- The README's NEMA 17 D-bore is 4.7 mm over its flat, as `boreModel` gives it (it said 4.8).

Upgrading: a `powerBudget` call with a duty above 1 or below 0 now throws. No printed size moves.
