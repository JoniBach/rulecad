---
title: every solid shapes draws is closed, and seal() joins the seams JSCAD's booleans leave
bump: minor
---
### Fixed

- Several of the package's solids were not closed: JSCAD's unions left seams where one piece met another part way
  along an edge, so an edge on one side had nothing on the other. Manifold refused them as "Not manifold" (a design on
  the manifold engine quietly fell back to JSCAD for them), printcheck reported holes and points in mid-air that were
  not there (a 608 bearing's seat across a part gave `print.closed`, and the M4 to M8 countersinks across a part
  `print.island`), and slicers had to repair them. Now `countersink` (both ways), `bearingSeat` across a part and
  `lm8uuPocket` are each drawn as one closed outline turned about their axis, or as teardrop sections along it, rather
  than as a union of overlapping pieces; `beltClamp` is its side view pushed out across the belt; `nutTrap`, `shell`,
  `lid`, `crushRibs` and `vents` have their seams joined. Every solid the package draws is checked closed, edge by
  edge, at a range of sizes and every direction it can face, and read by Manifold without a fallback.

### Added

- `seal(solid, { within })`: a JSCAD solid with its seams joined, so every edge of every face has exactly one edge
  running back along it. Corners within `within` mm (default 0.00001, up to 30 times that where it is needed) become
  one, a sliver thinner than that is dropped, and a corner lying on another face's edge is put into that edge. A solid
  with no seams comes back as it was. For a design's own JSCAD unions and cuts that Manifold or a slicer refuses.

For someone upgrading: the meshes of these shapes change (more or fewer triangles, a teardrop's roof now comes to a
sharp point where it was blunted by 0.05 mm), so cached builds and dimension diffs move; no printed size moves.
