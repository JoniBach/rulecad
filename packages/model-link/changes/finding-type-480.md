---
title: findings are typed with the kit's one Finding type, its level pass, info, warn or fail
bump: patch
---

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/model-link').Finding` (or `import type { Finding } from '@rulecad/model-link'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.
