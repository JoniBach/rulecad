---
title: npm pack --json reads cleanly while the viewer builds its site
bump: patch
---

### Fixed

- The viewer's build (`scripts/build.mjs`, run by npm before packing) now writes its list of site files to the error
  stream, not the output. Before, `npm pack --json` printed that line ahead of its JSON, so tools that read npm's JSON
  could not read the viewer's. Upgrading: nothing to do; the page and the files shipped are the same. No printed size
  moves.
