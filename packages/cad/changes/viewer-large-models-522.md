---
title: cad link refuses a long link no browser can open, and keeps the largest models for short links
bump: patch
---

### Fixed

- `cad link` made long links of any length up to 400,000 triangles, but browsers open links only up to about 2,000,000
  characters (near 300,000 triangles): larger links failed to open. A long link past that is now refused with a
  message giving its length and saying to make a short link (`cad link --short`, its data in a secret GitHub Gist).
  A short link still holds up to 400,000 triangles. In a workspace with no short links set up, the message also says
  how to set them up, since `--short` alone would make the same long link again.

**Upgrading:** for a model whose link is refused, add `"shorten": "gist"` to `"targets"` in `cad.config.json` and use
`--short` or `--md`. No printed size moves.
