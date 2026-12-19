---
title: edits accept the names of the parts a build makes, read from the parts of cad that make them
bump: patch
---

### Fixed

- An edit (`cad add`, `cad set`) may name a part the build makes that the file does not hold, as a guide's
  `g1-carriage-1`, a door's `door-hinge`, a supply's mount `psu-mount` or a join's bracket `y1-x1-bracket`. The edit
  commands kept their own list of those names, apart from the parts of cad that make them, and it had fallen behind:
  a fit or fasten naming a rail guide's rail (the guide's own id, `g1`) or the printed strip of nuts under it
  (`g1-nuts`) was refused, though `cad check` builds both. The edit commands now read the names from the parts of cad
  that make them, so the two cannot drift apart again.
- A guide's names are now its own kind's: a part only another kind of guide makes (`g1-belt` on a rail guide) is
  refused at the edit, as `cad check` would refuse it, where before any guide's part names were let through. The same
  goes for a guide's sliding joint: a lead screw or belt guide makes none of its own, so `g2-1` on one is now refused.
- A join's fitting is now named only by the fittings a join makes (`anchor`, `bracket`, `hidden`, `gusset`, `splice`):
  `y1-x1-plate` is refused at the edit, where before any word after the two beams' ids was let through.

**Upgrading:** nothing to do. An edit that names a part a build makes is accepted; one that names a part no build
makes is refused, with the same message as before. No printed size moves.
