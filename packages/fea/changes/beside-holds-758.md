---
title: besideHolds, the cells beside a support or load, is exported
bump: minor
---

### Added

- `besideHolds(grid, fixed, force, within = 3)`: which cells lie beside a held node (1) or a loaded one (2), out to
  `within` mm and never under one ring of cells. Stress where a support or load acts on a few points reads higher the
  smaller the cells, so cad's analysis and topopt's stress limits judge a part away from these cells. It was cad's
  own; the rule is unchanged.
- Upgrading: nothing to do.
