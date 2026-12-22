---
title: The guide and the arm's holder use printable(model, printer)
bump: patch
---

### Changed

- AGENTS.md says every library's `printable` takes a model and the printer (#490), names shapes' `countersinkCut`
  and `nutPocketCut` and a board's `v.pcb.mountHole`; the arm machine's holder checks its leaves with
  `v.flexures.printable({ ..., material, model }, printer)`.

Upgrading: nothing to do. No printed size moves.
