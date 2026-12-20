---
title: A rail's findings work out their numbers, then a verdict, then the words
bump: patch
---

### Changed

- `railModel`'s findings of a rail cut to length (`guide.holes`, `guide.end`, `guide.travel`) and `guideFit`'s where no
  slot nut is made for the rail's thread now work out their numbers first (the threads the slot's nuts are made in, a
  printed carrier that fits), then their level, then take their words from a small named helper. Their findings are
  held, word for word and figure for figure, to a record taken before the change (`test/finding-values.test.mjs`).

Upgrading: nothing to do. Every finding has the same level, code, values and words as before. No printed size moves.
