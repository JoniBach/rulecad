---
title: a printed beam's sag after creep is worked out under the loads that last
bump: minor
---

### Changed

- `checkFrame` and `frameChecks` solve a printed beam's sag after creep under the loads that last alone (issue #646). A
  joint's load can now say `brief: true` (a belt's push or a motor's reaction while it accelerates): it stays in every
  other check, and is left out of the sag after creep, as a motor's stall already was. The finding says so. A load that
  says nothing is taken to last, as before.
- Each load case of `structuralModel` says whether it is `held`, and `lasting` lists the cases creep is solved in.

Upgrading: nothing to change. Without `brief`, every figure is as before. No printed size moves.
