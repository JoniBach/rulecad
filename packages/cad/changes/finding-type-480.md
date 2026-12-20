---
title: findings are typed with the kit's one Finding type, its level pass, info, warn or fail
bump: patch
---

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave. The check's findings in `--json` are as
  before; AGENTS.md now lists the four levels and says `info` is a note to read, not a fault.

### Fixed

- A gear mesh's notes (such as a worm's ratio, or how its printed flanks drive) no longer put a line on the card
  `cad show` sends to the mirror, nor a `card` on the finding in `--json`: the card lists what is worth a look, and
  these notes, at `info`, are neither a pass nor a fault. The findings themselves are as before.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.
