---
title: AGENTS.md and EXAMPLES give npm create rulecad's options after --
bump: patch
---
### Fixed

- The `npm create rulecad` commands in AGENTS.md and EXAMPLES.md put `--` before their options (as
  `npm create rulecad my-arm -- --machine arm`); copied as written before, npm kept the options for itself and the
  command made the plain soap-tray workspace.

For someone upgrading: nothing to do. No printed size moves.
