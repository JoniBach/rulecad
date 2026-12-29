---
title: a new workspace lists manifold-3d 4
bump: minor
---

### Changed

- A new workspace's package.json asks for manifold-3d `^4.0.0`, which `@rulecad/shapes` and `@rulecad/flexures` now need.
  It asked for `^3.5.4`. No printed size moves.

Upgrading: a workspace made before is as it was. When you take the kit's new versions there, install manifold-3d in the
same command: `npm install @rulecad/cad@latest manifold-3d@4`.
