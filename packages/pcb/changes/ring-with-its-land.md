---
title: a mounting hole's ring counts its bare land
bump: patch
---

### Fixed

- **`pcb.ring` counts the bare land round a mounting hole (#1159).** KiCad draws a mounting hole as a plated pad with
  bare copper of the same pin over it. Only the plated pad was measured, so a 3.2 mm hole in a 3.6 mm pad got the
  warning for a 0.2 mm ring, though a land 6 mm across was on each side. Each side of the board is now measured by its
  widest copper, and the side with less is the ring. A land on one side alone does not help the other, so that hole
  still warns.

Upgrading: nothing to change. A warning or a failure for such a hole can go. No drilled size, copper or track moves.
