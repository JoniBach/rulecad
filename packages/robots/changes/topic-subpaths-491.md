---
title: refuse and zeros no longer exported
bump: minor
---
### Changed

- `@rulecad/robots` no longer exports `refuse` or `zeros` (#491). `refuse` was `refusal`'s old name, kept for one
  release by 0.4.0; `zeros` (a chain's home pose, a joint value of 0 for each joint) was a helper of the package's own
  that had become public by accident.

Upgrading: write `refusal` where a program used `refuse` (the same function), and `new Array(chain.dof).fill(0)` where
it used `zeros(chain)`. No result changes and no printed size moves.
