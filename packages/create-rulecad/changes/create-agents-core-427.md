---
title: A new workspace's AGENTS.md is the short core
bump: patch
---

### Changed

- The template's `AGENTS.md` (a copy of `@rulecad/cad`'s) is now a 79-line core, from 366 lines: what only some
  designs need (frames, machines, circuit boards, cases, gears and more) is a topic note that `npx cad agents <topic>`
  adds, and `npx cad check` names the one a design needs. The template's README says so, and that a circuit board's
  autorouter is installed on its own: a board that needs it stops with the `npm install` line to run. No printed size
  moves.
