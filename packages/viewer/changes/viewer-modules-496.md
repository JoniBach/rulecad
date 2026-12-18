---
title: the page's code is split into modules, one for each part of the page; the page works as before
bump: patch
---

### Changed

- `site/view.mjs` was one file of over 2,600 lines. It now opens the page, and each part of the page is a module of its
  own in `site/`: `project.mjs` (the model, its parts panel and controls, with `scene.mjs` and `parts-list.mjs`),
  `slicing.mjs`, `motion.mjs`, `wires.mjs`, `drawing.mjs` (a machine's pen, with `strip.mjs` and `playback.mjs`),
  `build-page.mjs`, `split.mjs`, `rules-sheet.mjs` and `flat-views.mjs`. The helpers they share (an element made, a
  file saved, a point of the model placed on the page) are written once, in `common.mjs`.
- A machine's pen and playback (`drawing.mjs`) load only for a link that has a machine, as `@rulecad/robots` already
  did.
- The build copies `@rulecad/model-link`, now several modules, into `site/model-link/` (it was `site/model-link.mjs`).

**Upgrading:** nothing changes on the page. If you host the page, copy the whole `site/` folder, as before: it holds a
few more files. No printed size moves.
