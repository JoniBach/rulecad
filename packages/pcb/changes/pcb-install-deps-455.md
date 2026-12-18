---
title: The README says how large a board install is, and that one library comes from GitHub
bump: patch
---

### Changed

- The README now says, where boards are introduced, what installing @rulecad/pcb brings: 363 packages and about
  850 MB, nearly all of it tscircuit's libraries and what they install; that `npm audit` lists advisories in that
  tree, whose fixes need newer major versions than those libraries accept so far; and that one of them,
  `@tscircuit/pcb-trace-linter`, is fetched from GitHub rather than npm, so a board install needs to reach GitHub.

Upgrading: nothing in the package's code changes, and nothing printed or made moves.
