---
title: every export described
bump: patch
---

### Fixed

- Sixteen exports that had a plain comment or none (`views`, `png`, `schematicPng`, `render`, `solids`, `outputs`,
  `fromLayout`, `laneOrder`, `pico`, `picoPin`, `picoGpio`, `do35`, `stripModel`, `padsOnBoard`, `viaHoleGaps`,
  `sourceEdgeGap`) and `codes` say what they are in their JSDoc. Every export now has a sentence of its own on the
  package's new reference page on the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and
  in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.
