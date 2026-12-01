---
title: cad fasten's seat check reads the head's bearing face
bump: patch
---

### Fixed

- `cad check`'s `fasten.seat` pressure under a head takes the ring out to the head's bearing face (dw, from its
  thread's rule set) that `@rulecad/fixings`' `seating` reads, not its outline or flats. A metric cap, button or hexagon
  head's seat now takes 25 to 55% less, so the most it may be tightened to falls and some seats that passed warn.
  The shelf in EXAMPLES.md's chapter on fixings now tightens its M3 cap screws to 0.12 N m, where it was 0.16.

Upgrading: re-check designs whose screws sit on printed seats near their limit. No printed size moves.
