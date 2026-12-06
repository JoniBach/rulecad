---
title: every finding code cad gives is listed, and assemblies and releases get tests of their faults
bump: patch
---

### Added

- Tests that build an assembly wrong in one way and expect the check to fail it: a cylindrical, a ball and a path joint
  each taken past its range (`joint.range`) and a loop left apart (`loop`), each beside the same assembly made right,
  which passes. Two more mark the keys the README documents that the assembly schema still refuses, a loop's
  `tolerance` and a motor's `deflection`, as known faults until issue #523 puts the schema right.
- Tests of the release paths no test reached: a minor and a major bump through `cad release`, a `--bump` lower than the
  changes need refused and `--force` overriding it, a project release's bump as the biggest of its objects', and
  `cad printed` against a release.
- A guard, `node scripts/check-codes.mjs`, that lists every finding and refusal code cad gives and fails a new one
  with no test that builds its fault (CONTRIBUTING.md says how to write one).

For someone upgrading: nothing changes in how cad behaves or in any printed size; this is tests and a guard only.
