---
title: The mount's checks of its plate and screws work out their numbers, then a verdict, then the words
bump: patch
---

### Changed

- `mountModel`'s checks of the plate (`mount.plate`), the screws' length (`mount.screw`) and the thread they engage in
  the motor (`mount.engagement`) now work out their numbers first, then their level, then take their words from a
  small named helper, so a formula can be checked without reading the message. Their findings are held, word for word
  and figure for figure, to a record taken before the change (`test/finding-values.test.mjs`).

Upgrading: nothing to do. Every finding has the same level, code, values and words as before. No printed size moves.
