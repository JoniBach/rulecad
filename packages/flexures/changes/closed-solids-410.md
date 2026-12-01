---
title: every flexure is drawn as a closed solid
bump: patch
---
### Fixed

- Most flexures were not closed solids: JSCAD's unions of the blocks and leaves they are made of left seams where one
  piece met another part way along an edge. Manifold refused them as "Not manifold" (a design on the manifold engine
  fell back to JSCAD), and slicers had to repair them. Every solid the package draws with JSCAD's booleans now has its
  seams joined (a copy of `@rulecad/shapes`' `seal`), so each is closed: checked edge by edge at the sizes the
  package's own tests draw them, and read by Manifold without a fallback.
- A parallel guide with shaped leaves (`taper` or `fillet`) had real holes: the union lost slivers along the tapered
  faces, about 1.2 mm³ in the README's guide. Its blocks and leaves are now drawn as one outline, the window between the
  leaves a hole in it, and stood up together; its volume is now the leaves' profile exactly.
- The gripper's rounds overlap the parts they join by a hundredth of a millimetre, where laid edge to edge the union
  could pinch a corner to a line four faces shared.
- `snapPin` and `snapSocket` (from `@rulecad/fixings`) are closed solids too.

For someone upgrading: the meshes change (cached builds and dimension diffs move). The shaped parallel guide gains the
slivers it had lost, a few hundredths of a millimetre along its leaves; no other printed size moves.
