---
title: closestAt declares its overlap
bump: patch
---

### Fixed

- `closestAt` gives `overlap: true` when the two solids run into each other, as its README says, but its type left
  `overlap` out, so a strict TypeScript project reading `closestAt(a, b).overlap` was refused. It is now declared
  (`overlap?: true`). The README shows it in TypeScript.

Upgrading: nothing to do. No result changes.
