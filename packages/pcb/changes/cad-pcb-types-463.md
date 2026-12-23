---
title: Type declarations shipped
bump: patch
---

### Fixed

- `@rulecad/pcb` now ships type declarations (`pcb.d.mts`, one beside each module, and `codes.d.mts`), named in its
  `exports` with a `types` condition. Before, a TypeScript project that imported it was refused ("could not find a
  declaration file") and an editor showed no help.
- `fabFiles`, `kicadFiles`, `pinHeaders` and `clearLabels` now say the options they read (`source`, `clearance`,
  `track`, `edgeExempt`; a header's sizes; a label's `reach`, `area` and the rest) and what they give.

Upgrading: nothing to do in JavaScript. TypeScript users get the types, and may see new errors where their code relied
on the package being untyped. Many board functions still take and give plain objects. No board, file or check changes.
