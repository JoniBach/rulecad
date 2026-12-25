---
title: what print.pieces means, now that breakaway supports are left out of it
bump: patch
---

### Changed

- The README's list of finding codes says that `print.pieces` leaves a part's built-in breakaway supports out of the
  pieces it counts, as `@rulecad/printcheck` now does: `cad check` no longer calls such a support a loose piece.

Upgrading: nothing to change. No printed size moves.
