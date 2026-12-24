---
title: loads from CDNs
bump: patch
---
### Fixed

- The package loads in a browser from esm.sh and jsDelivr. It read its figures from @rulecad/rules as JSON modules
  (`import … with { type: 'json' }`), which those CDNs cannot hand on, so the import failed ("Failed to fetch
  dynamically imported module"); it now imports the same sets as the modules @rulecad/rules publishes beside them
  (`m3.mjs`). A new guide, "Use it in a browser", gives the CDN addresses, the kit's import map and how to serve your
  own copy.

Upgrading: needs the @rulecad/rules release that has the modules (installed with it); nothing else to change. The
figures are the same, so no printed size moves.
