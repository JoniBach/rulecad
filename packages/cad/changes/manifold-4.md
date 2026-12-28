---
title: the advice to install Manifold names version 4
bump: patch
---

### Changed

- Where cad says to install manifold-3d, it now says `npm install manifold-3d@4`, the version the kit's packages need. A
  plain `npm install manifold-3d` stays on version 3 in a workspace whose package.json says `^3`. No printed size moves.

Upgrading: in a workspace that lists manifold-3d, run `npm install @rulecad/cad@latest manifold-3d@4`. If version 3 is
left in place, a design built with Manifold is refused with that advice, and in a workspace on JSCAD's engine overlaps
are measured as they are with no manifold-3d installed.
