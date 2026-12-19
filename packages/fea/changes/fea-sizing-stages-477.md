---
title: frame sizing cut into named stages, and pattern and assemble typed and documented
bump: patch
---

### Changed

- `sizing` (from `@rulecad/fea/frame`) was one long function. It is now a short pipeline of named stages: reading the
  request, solving a design, the two searches (every design, or steps) and the explanation of the result. What each
  search passes over, and why, is written beside it. The answers are the same: every sizing case in
  the package's own tests, and a set of ties (choices of one weight, groups that help as much), give the same choices,
  totals, designs tried, governing limits and checks as before, which a test now holds them to.
- `pattern` and `assemble` (from `@rulecad/fea`), which build a grid's stiffness matrix in blocks for a backend of
  one's own, now have their types (a `MatrixPattern`, not `any`) and a place in the README, under Backends. They stay
  exported, as before.

**Upgrading:** nothing to change. Sizing chooses the same sections as before, so no printed size moves.
