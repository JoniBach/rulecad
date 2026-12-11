---
title: A tweak range's ends must be plain numbers, so a value set outside the range is always refused
bump: patch
---

### Fixed

- A tweak range's end written as an expression (`tweak: { min: 'wall * 2', max: 40 }`) was compared with the value set
  as text, and a number is never smaller or larger than text, so every value passed: `--set` could put the variable
  anywhere. `resolve` now refuses a tweak range whose `min` or `max` is not a plain number (an expression, a number in
  quotes, a missing end), by name, with the code `var.tweak` and the path to the end, whether or not anything is set.
- Upgrading: write each end of a tweak range as the figure itself. A design with an expression there, which none of the
  kit's designs has, now stops with a message naming the variable and the end. No printed size moves.
