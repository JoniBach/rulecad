---
title: The overlap check no longer reads a JSCAD seam as an overlap, and a workspace can set its boolean engine
bump: minor
---
### Fixed

- Without Manifold, `cad check` measured an overlap with JSCAD, which counts a volume from the world's origin even for
  faces that enclose nothing. A JSCAD union can leave a face of no thickness across a bore where two of its solids
  meet (a gear's top and the drum unioned on), so a gear on the shaft in its bore failed with "overlap by 39.018 mm³",
  more the higher it sat, though no material was in the bore. JSCAD's answer is now measured from the middle of what
  it found, so a flat face measures nothing; one that encloses nothing (faces along an open seam), or under 0.5 mm³,
  is a warning that says how to measure it with Manifold, not a failure. Measured by Manifold, every overlap fails as
  before. Sweeps no longer count faces along an open seam as a collision.

### Added

- `"engine"` in cad.config.json: `"manifold"` builds every design whose object names no engine with Manifold
  (`"jscad"`, the default, with JSCAD). Without `manifold-3d` installed, designs are built with JSCAD and cad says once
  how to install it. An object's `"engine": "jscad"` keeps it on JSCAD; `CAD_ENGINE` still sets every design for one run.
  AGENTS.md says so, in place of "the workspace can switch them to Manifold without touching the design".

For someone upgrading: in a workspace without Manifold, a small overlap (under 0.5 mm³) or one along an open seam is
now a warning in place of a failure; the overlap cache is measured again once. Nothing changes where Manifold measures.
No printed size moves.
