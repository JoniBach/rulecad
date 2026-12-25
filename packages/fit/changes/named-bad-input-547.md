---
title: a mesh with no faces is refused
bump: minor
---
### Added

- Refusals carry the code `fit.input`, with the field refused and what it got; it is listed in `@rulecad/fit/codes`.

### Changed

- `closest` and `closestAt` refuse a mesh with no faces (#547). They answered Infinity, as if the two were far apart, so
  a check on an empty mesh passed.

Upgrading: if you measure to a list that may be empty, look at its length first. Gaps between real meshes are as they
were, and no printed size moves.
