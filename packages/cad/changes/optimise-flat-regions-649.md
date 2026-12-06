---
title: cad optimise takes a flat problem's load given as a polygon
bump: patch
---

### Fixed

- `cad optimise` on a flat problem whose load was a polygon (`points`) stopped with "Cannot read properties of
  undefined (reading '0')". It now optimises, the load acting at the polygon's middle when its twist is worked out.
- A support, load or output that cannot meet a flat plate (a cylinder lying along x or y, a box with three sizes) is
  refused by name, rather than reported as not on any material.
- `cad check`'s analysis of a flat part grows its supports and loads by topopt's own rule (`growRegion`), so the two
  can no longer drift apart. What it catches is unchanged.

For someone upgrading: cached optimisations run again (topopt's solver code changed). No printed size moves.
