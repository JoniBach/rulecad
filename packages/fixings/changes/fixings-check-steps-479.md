---
title: The strength checks work out their numbers, then a verdict, then the words
bump: patch
---

### Changed

- `stripping`, `preload`, `seating`, `screwLoad` and `printedBoltModel` each worked out their figures, chose pass or
  fail and wrote the sentence in one long expression, so a formula could be checked only by reading the message. Each
  now works out its numbers first, then its level, then takes its words from a small named helper. Their findings
  are held, word for word and figure for figure, to a record taken before the change
  (`test/finding-values.test.mjs`), and their values to sums worked by hand.

Upgrading: nothing to do. Every finding has the same level, code, values and words as before. No printed size moves.
