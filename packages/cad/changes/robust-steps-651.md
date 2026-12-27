---
title: a robust mechanism is given 700 steps
bump: minor
---

### Changed

- With `@rulecad/topopt`'s change of the same name, `cad optimise` gives a mechanism with `"robust": true` up to 700
  steps where its problem gives no `"steps"`; it gave 300, and a solid 500. The line it prints before it starts says so
  ("up to 700 steps"), and expects more time to match. A run that settles stops as soon as it did before. One that never
  settles, most often under a stress or strain limit or with a filter of two cells or more, runs all 700, and takes more
  than twice as long as it did (a solid, nearly half as long again). Every other problem is given the steps it was. To
  have a run as it was, give the problem `"steps": 300` (`500` for a solid) (#651).
- The problem schema's text for `steps` names each default (300 for a flat part, 500 for a solid, 700 for a mechanism
  with `robust`, 1000 for the lightest layout under a stress limit), where it named 300 alone, and
  `docs/optimised-parts.md` says what a robust mechanism is given.

### Printed sizes that moved

- None in the examples or templates: none of them has a robust mechanism.
- A part drawn from a robust mechanism of your own whose problem gives no `"steps"` changes shape when it is next
  optimised, if its run used to run out of steps (`cad optimise` printed "stopped before it settled"): it now goes on
  until it settles, or to 700 steps. Check its travel and its peak stress before printing it again: a run that never
  settles can come out worse at 700 steps than at 300, and past its limit (topopt's note has figures). A run that
  settled comes out the same.
