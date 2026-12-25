---
title: A refusal from the kit's hardware packages keeps its code
bump: minor
---

### Changed

- `cad check --json` and the other `--json` answers give what `@rulecad/fixings` or `@rulecad/frames` refused in an
  assembly (a screw, a profile, a join, a fitting, a panel, a guide, a magnet, a generated frame) under that package's
  code, such as `fixings.name` or `frames.fit`, where they gave `cad.refused`. The page of finding codes says what each
  means. The words are as they were. An edit refused because the assembly would no longer build is still `edit.build` or
  `frame.refused`.

Upgrading: a program that took `cad.refused` for one of these reads the new code instead. No printed size moves.
