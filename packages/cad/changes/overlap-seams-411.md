---
title: The overlap check no longer reads a JSCAD seam as an overlap, and a workspace can set its boolean engine
bump: minor
---
### Fixed

- Without Manifold, `cad check` measured an overlap with JSCAD, which counts a volume from the world's origin even for
  faces that enclose nothing. A JSCAD union can leave a flat face of no thickness across a bore where two of its
  solids meet (a gear's top and the drum unioned on), so a gear on the shaft in its bore failed with "overlap by
  39.018 mm³", more the higher it sat, though no material was in the bore. JSCAD's answer is now measured as what its
  faces enclose, with such flat faces left out: one by itself measures nothing, and one beside a real overlap changes
  nothing, so the same gear on a shaft too wide for its bore fails by the true volume.
- An overlap under 0.5 mm³ that only JSCAD measured is a warning that the parts "may overlap", saying how to measure it
  with Manifold, not a failure. `cad check --sweep` and a gait's sweep say such parts "may hit", and warn where
  nothing else collides. Where JSCAD finds faces that close into no solid and are no flat film, the overlap still
  fails, its volume given as "about", with the same advice. Measured by Manifold, every overlap fails as before.

### Added

- `"engine"` in cad.config.json: `"manifold"` builds every design whose object names no engine with Manifold
  (`"jscad"`, the default, with JSCAD). Without `manifold-3d` installed, designs are built with JSCAD and cad says once
  how to install it. An object's `"engine": "jscad"` keeps it on JSCAD; `CAD_ENGINE` still sets every design for one run.
  Any other value is refused (`engine.unknown`). AGENTS.md says so, in place of "the workspace can switch them to
  Manifold without touching the design".

For someone upgrading: in a workspace without Manifold, an overlap under 0.5 mm³ is now a warning in place of a
failure (in the check and in a sweep), and an overlap measured through a part with a seam face in it reports its true
volume; the overlap cache is measured again once. Nothing changes where Manifold measures. No printed size moves.
