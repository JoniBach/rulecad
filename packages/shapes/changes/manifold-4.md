---
title: the manifold engine runs on manifold-3d 4
bump: minor
---

### Changed

- **`ops('manifold')` needs manifold-3d 4.** The package's optional peer is `^4.0.0`, no longer `^3.5.0`. On version 3 it
  is refused by name (`engine.missing`), with the command that puts it right: version 4 joins the corners of a mesh
  another way, so version 3 would leave every boolean to JSCAD without a word.
- The same solids come out, some with fewer triangles. No printed size moves.

Upgrading: in a workspace that lists manifold-3d, install the new version in the same command as the kit's, `npm install
@rulecad/cad@latest manifold-3d@4`. A plain `npm install manifold-3d` stays on version 3 where package.json says `^3`. Do
not put version 4 under an earlier version of this package or of `@rulecad/flexures`: npm lets you, and their checks
then miss faults.
