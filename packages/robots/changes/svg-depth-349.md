---
title: an SVG nested far deeper than a drawing needs is refused in plain words
bump: patch
---

### Fixed

- `svgToStrokes` refuses an SVG whose elements nest more than 256 deep, with `svg.input` and the limit named. Before,
  a file 20,000 groups deep stopped it with "Maximum call stack size exceeded".

Upgrading: no drawing program nests that deep; nothing else changes. No printed size moves.
