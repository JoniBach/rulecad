---
title: v.pcb.mountHole is bound as v.pcb.mount was; the libraries' new names
bump: minor
---

### Changed

- A board's `v.pcb.mountHole('M2', x, y)` reads the workspace's thread sets, as `v.pcb.mount` (its old name, kept for
  one release and bound the same) did (#490).
- cad calls the libraries by their new names: topopt's `printableDensities`, model-link's `mendMesh` and
  `frameMatrix`, motors' `torqueCurve` and fit's `inside(faces, point)`.
- The README, AGENTS.md and EXAMPLES.md use the new forms: `printable(model, printer)` in every library (a flexure's
  material and model in the part, a gear's width in its model), `v.shapes.nutTrapCut`, `v.pcb.keyGrid` and
  `v.pcb.mountHole`; `v.motors` takes a motor by its catalogue name.

Upgrading: nothing to do; a design on the old names still builds for one more release. No printed size moves.
