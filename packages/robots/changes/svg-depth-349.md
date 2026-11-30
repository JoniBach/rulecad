---
title: an SVG nested far deeper than a drawing needs is refused in plain words
bump: patch
---

### Fixed

- `svgToStrokes` refuses an SVG whose elements nest more than 256 deep, with `svg.input` and the limit named. Before,
  a file 20,000 groups deep stopped it with "Maximum call stack size exceeded".
- `svgToStrokes` refuses, with `svg.input`, a drawing that flattens to more than 2,000,000 points (one curve with its
  control points far off the page made 16 million and filled memory) and a comment, CDATA section, `<?…?>` or
  `<!DOCTYPE` that is never closed (a megabyte of `<!--` took minutes to read). A transform made of many openings is
  read in one pass.

Upgrading: no drawing program nests that deep, flattens that far or leaves a comment open (browsers refuse such a
file); nothing else changes. No printed size moves.
