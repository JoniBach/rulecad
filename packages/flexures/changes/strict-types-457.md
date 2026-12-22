---
title: The types of beamSystem() and the body stage match what they take
bump: patch
---

### Fixed

- `beamSystem()` is typed with the `pins` it takes (a point on one body kept on the same point of another, free to
  turn) and a beam's `density`, and the lamina body stage with the options it reads: the published types named
  options of an untyped object, which failed to compile in a strict TypeScript project.

For someone upgrading: nothing changes in what the package does, and no printed size moves.
