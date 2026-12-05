---
title: The leg's shin has a groove where it turns over the knee clips' screw heads
bump: patch
---

### Fixed

- The shin in `npm create rulecad -- --machine leg` passed 0.2 mm over the knee's three clips, but each clip's M3 cap
  screw head stands 3 mm above its clip, so a knee bent past a post would drive the shin's bar into that head. The
  stand's own walk never bends the knee that far; the bench's quadruped, which shares the shin, does, and its gait check
  failed on it. The shin now has a ring groove 3.5 mm deep and 7 mm wide in the face of its bar, at the posts' 37 mm
  radius, so the bar clears every head by 0.7 mm at any knee angle.

For someone upgrading: a printed size moves. Print the shin again only if your knee bends past a clip's post; the
stand's checks and its walk are unchanged. A workspace made before keeps its own shin.
