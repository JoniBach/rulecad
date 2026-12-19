---
title: The live view runs on three.js 0.187
bump: patch
---

### Changed

- cad's live view and its preview pictures now use three.js 0.187 (was 0.186). Nothing they draw with changed in
  that release: the parts that did (reflections, virtual reality, the newer WebGPU renderer, drawing into an image
  held in memory) are ones cad does not use.

Upgrading: nothing to do. Nothing printed or made moves.
