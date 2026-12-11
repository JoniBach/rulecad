---
title: The object schema takes only plain numbers for a tweak range's ends
bump: patch
---

### Fixed

- The object schema let a tweak range's `min` and `max` be expressions (`"min": "wall * 2"`), which `--set` and the
  model page then failed to hold a value to: every value passed. The schema now takes a plain number at each end, and
  `@rulecad/variables` refuses any other end by name (`var.tweak`), so a value set outside a tweak range is always
  refused.
- Upgrading: write each end of a tweak range as the figure itself. None of the kit's designs uses an expression there.
  No printed size moves.
