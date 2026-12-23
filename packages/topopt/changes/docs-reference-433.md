---
title: the README links its reference on GitHub, and every export described
bump: patch
---

### Fixed

- The README's L-bracket picture and its script, `reference/lbracket.mjs`, are linked on GitHub: the `reference`
  folder is not in the npm package, so the picture was missing on npm and the link went nowhere (#433).
- `codes` says what it holds in its JSDoc. Every export now has a sentence of its own on the package's new reference
  page on the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover.

Upgrading: nothing to change; no printed size moves and no finding changes.
