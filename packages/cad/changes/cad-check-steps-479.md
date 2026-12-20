---
title: The screw length, planetary and fit checks take their words from small named helpers
bump: patch
---

### Changed

- The screw check's words on a screw's length (where none into a slot nut is sold, the one chosen, a length given that
  falls short, reaches a slot's floor, bottoms out or stands proud) and on the thread it engages, a planetary's words
  (a planet out of phase, the ratio, a second ring's turning) and a fit's words and card were each written in one long
  line with the choices inside it. Each check now works out its numbers, then its level, then takes its words from a
  small named helper; the planetary's phase sums share one helper for an angle out of phase. The helpers' words are
  held to a record taken before the change (`test/finding-values.test.mjs`).

Upgrading: nothing to do. `cad check` says the same findings, in the same order and the same words, with the same
figures. No printed size moves.
