---
title: every export described
bump: patch
---

### Fixed

- The modules cad offers under its own paths (`@rulecad/cad/workspace`, `/rules`, `/design`, `/layout`, `/assembly`,
  `/versions`, `/links`, `/edit`, `/optimise`, `/threemf` and the rest) give each of their exports a first sentence
  that says what it is: 47 had none. Every export now has a sentence of its own on the package's new reference page on
  the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).
- `codes`, its finding codes, says what it holds in its JSDoc.

Upgrading: nothing to change; no printed size moves and no finding changes.
