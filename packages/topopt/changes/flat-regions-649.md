---
title: a flat problem takes a polygon load, refuses a region that cannot meet its plate by name, and exports growRegion
bump: minor
---

### Fixed

- In a flat (2D) problem, a load given as a polygon (`points`) stopped `discretise` with "Cannot read properties of
  undefined (reading '0')", as `resultant` read the load's centre point, which a polygon has none of. A load without a
  point (a polygon, or a mesh) now acts at the middle of its bounding box when its twist is worked out.
- In a solid (3D) problem, a load drawn flat (a polygon, or a box or point given only x and y, which is a prism through
  the part) gave a case's twist as NaN, so a balanced pair of such loads lost its twist from the result unseen. It now
  acts at the height of the case's other loads (or 0), so it adds no lever along z.
- A support, load or output that cannot meet the problem's grid is refused by name, saying what is wrong and what to
  give instead. In a flat problem that is a cylinder lying along x or y, a box with three sizes, or a solid mesh not
  read as its section; in a solid problem, a point or cylinder across z given only x and y. Each used to be reported as
  "isn't on any material", which sent the user to move it rather than to change its shape.

### Added

- `growRegion(region, mm)`: a region grown all round, the rule supports, loads and outputs are caught by (a box's
  sizes by twice the distance, a ball's or cylinder's radius by it and a cylinder's length by twice it; a polygon or
  mesh as drawn). cad's flat analysis now uses it rather than a copy of its own.

For someone upgrading: a problem whose support or load could never touch its grid now stops with a plain refusal
instead of "isn't on any material". Cached optimisations run again, as the solver's code is part of their key. No
printed size moves.
