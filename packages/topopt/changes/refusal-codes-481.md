---
title: every refusal carries a code, the field at fault and what it got, with its words kept
bump: minor
---

### Changed

- Every refusal goes through `@rulecad/fea`'s `refuse`: the `Error` it throws keeps its words and carries `code`
  (`topopt.size`, `topopt.count`, `topopt.material`, `topopt.load`, `topopt.region`, `topopt.option`,
  `topopt.process`, `topopt.symmetry`, `topopt.grid`, `topopt.input` or `topopt.mma`), `field` (such as `filter`,
  `material.E`, `cases.lod`, `grid.nx` or `density[4]`) and `got` (what was given there). `optimise({})` still says
  "filter: the filter's radius is a distance above 0 mm, …", now with the code `topopt.size` and the field `filter`.
- `optimise`, `model` and `discretise` refuse null, or anything else that is not an object, as their spec, problem or
  options with the code `topopt.input`, and `discretise` refuses a problem with no space (`topopt.region`, field
  `space`), where before they met JavaScript's own `TypeError`.

Upgrading: nothing to do; read `e.code` and `e.field` rather than the words if you tell refusals apart. No figure
changes, so no printed size moves. (`@rulecad/cad` keeps an optimisation's densities by the code that made them, so a
kept result is optimised again once.)
