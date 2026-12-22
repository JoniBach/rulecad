---
title: A mount's joint says whether it slides
bump: patch
---

### Changed

- `@rulecad/frames/check`'s `mountStation` (and the structural model's mounts) reads `joint.slides`, true where the
  joint moves the mount along its beam, in place of comparing the joint's `type` with `"prismatic"`: the caller, which
  knows the joint types (`@rulecad/cad`), says it, so this package needs no table of them (#474).

Upgrading: a program that builds the frame's input itself gives each mount's joint `slides: true` where it is a
sliding joint. `cad check` does this already, and its findings do not change. No printed size moves.
