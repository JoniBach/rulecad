---
title: loads from CDNs
bump: patch
---
### Fixed

- The package loads in a browser from esm.sh and jsDelivr. It failed there through @rulecad/fixings, which read its
  figures as JSON modules that those CDNs cannot hand on; fixings now reads them as plain modules. A new guide, "Use it
  in a browser", gives the CDN addresses, the kit's import map and how to serve your own copy.

Upgrading: nothing to change; no printed size moves.
