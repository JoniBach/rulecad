---
title: resolve declares its units
bump: patch
---

### Fixed

- `resolve` gives `units`, the variables whose expressions mix units or come to another unit than they say, but its
  type left them out, so `resolve(design).units` was refused in a strict TypeScript project. It is now declared
  (`{ name, path, message }[]`). The README shows it in TypeScript.

Upgrading: nothing to do. No result changes.
