---
title: clip and link stresses follow every edit
bump: patch
---
### Fixed

- `cad check` keeps the finite-element results for a joint's printed clips and for a bent link in `.cache`, as they
  are slow to work out. They were kept under the part's number of triangles and its first one or four triangles, and
  left out the material's Poisson's ratio, so a clip edited without changing those (a thinner neck, a taller tip) was
  given the old clip's stress: a clip made four times thinner kept its pass, where worked out afresh it fails. Each
  result is now kept under a hash of every triangle of the part, the material (stiffness and Poisson's ratio), the
  loads, the cell size and a version, as a motor mount's already was; the three share one way of naming them
  (`lib/fe-key.mjs`).

For someone upgrading: the first `cad check` after the upgrade works out each clip, link and motor mount again, once,
so it is slower. A clip or link that passed from a stale result may now fail or warn; that is its real margin. No
printed size moves.
