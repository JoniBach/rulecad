---
title: needs Node 22.13 or later, the version the kit is tested on
bump: minor
---

### Changed

- @rulecad/model-link now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package,
  and the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either. Its
  header said Node 18, where `encode` and `decode` could not run (their `deflate-raw` compression arrived in Node
  20.12); it now says Node 22.13 too.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.
