---
title: a plane's vias keep clear of a pad's corners
bump: patch
---

### Fixed

- **A plane's via keeps the board's gap from a plated pad's corners (#1174).** The vias that join a ground plane, and the
  short tracks to them, were placed as if every plated pad were round. A via could touch the corner of a square pad or
  stand too near a long one's, and `pcb.drc` then failed the board. Each pad is now measured by its own copper, turned
  as it is, its corners square or rounded.

Upgrading: build a board with planes and square or rectangular plated pads again. A via or a track too near such a pad
moves, and every other stays where it was. Nothing moves on the kit's example boards, and no hole changes its size.
