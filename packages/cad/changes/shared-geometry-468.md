---
title: Kept results are keyed by the shared geometry too, and a board's by all of the board engine's code
bump: patch
---

### Fixed

- A board's build is kept by the board engine's code (`engineId`), which read only the top-level modules of
  @rulecad/pcb and @rulecad/smooth: a change to the Gerber writer pcb ships in its `vendor/` folder kept every board
  built by the old one. It now reads every module of pcb, its folders too, every module of smooth, and the geometry
  both take from @rulecad/fea (`geom.mjs`), each by its path and its text.
- An optimisation's kept densities and shape, a part's kept analysis, a clip's, a link's and a motor mount's kept
  finite elements, and a frame fitting's are now keyed by @rulecad/fea's shared geometry and small solves
  (`@rulecad/fea/geom`) as well as by fea.mjs: fea.mjs and topopt's solver take code from it, so a change there would
  have kept results made by the old code.

Upgrading: each kept result of these kinds is worked out again once, the first time it is asked for, and a board's
engine reads as changed once. No printed size moves.
