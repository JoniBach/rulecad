---
title: finishCircuit() is typed with its clearance option
bump: patch
---

### Fixed

- `finishCircuit()` has types for what it takes and gives, its `clearance` (copper to copper, mm) among them: the
  option had no type, so the published types failed to compile in a strict TypeScript project.

For someone upgrading: nothing changes in what the package does.
