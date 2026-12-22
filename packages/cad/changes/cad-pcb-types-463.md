---
title: Type declarations for every library subpath
bump: patch
---

### Fixed

- `@rulecad/cad`'s library subpaths (`@rulecad/cad/assembly`, `/design`, `/check`, `/links`, `/codes` and the rest)
  now ship type declarations: a `.d.mts` beside each module, named in each subpath's `types` condition. Before, an
  editor showed no help for them, and a TypeScript project that imported one was refused ("could not find a
  declaration file"). A finding is the kit's one `Finding` type (`import type { Finding } from '@rulecad/cad/check'`).
- The JSDoc of `beamOf`, `chainOf`, `sweep`, `pick` and `checkSets` now says what each takes and gives, so their
  declarations are made and read cleanly (the compiler now makes them for every module in `lib/` without an error).

Upgrading: nothing to do in JavaScript. A TypeScript project that imported a subpath as untyped now has its types, and
may see new errors where it relied on that. No finding, refusal or figure changes, and no printed size moves.
