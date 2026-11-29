---
title: A beam's holes, pockets and drills are checked against its real ends and section
bump: patch
---
### Fixed

- A hole near a mitred end was measured from a square end, so a hole drilled into the air past a 45° cut passed. Holes, pockets and notches are now measured from the cut itself, square to it, over the whole hole or pocket (a pocket by its own outline, its rounded corners as cut), and the mitre may come before or after them in the list. The finding says how far along the beam to move the hole.
- A pocket wider than its face or deeper than the beam, a hole (drilled, access or counterbored) deeper than the beam on its line, and two holes or pockets on one face that overlap with neither inside the other, all passed with no finding. Each now fails as `beam.op`, naming the operation by its index and address (`refs: { op, at }`, with `with` for the other of two that cross). A hole wholly inside a pocket, or a smaller hole inside a larger one, still passes.

If you upgrade: a beam with one of these impossible cuts that passed now fails its check; a valid beam's cut-and-drill sheet and its other findings are as they were. No printed size changes.
