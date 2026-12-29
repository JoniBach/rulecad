---
title: cad check --json gives the code of what gears, shapes and variables refuse
bump: minor
---

### Changed

- `cad check --json`, and every command that answers in JSON, gives a design refused by `@rulecad/gears`,
  `@rulecad/shapes` or `@rulecad/variables` that package's own code, as it does for `@rulecad/fixings`: `gears.input`,
  `gears.fit`, `shapes.input`, `shapes.fit` or `var.expression`, where it gave `design.run`. The words are the same.
  An error of the design's own still gives `design.run` (#1002).
- A variable given a value that is none of its names gives `var.choice`, and an expression that uses a list as a number
  `var.list`. Both gave `var` from `cad check`; `cad set` gave `cad.refused` for a wrong choice. Where the wrong choice is
  in the design's own JSON, the answer's `path` says where (`variables.fit.value`).
- An expression in an assembly that cannot be read or worked out (`"at": ["1 +", 0, 0]`) gives `var.expression`. It gave
  `cad.refused`.

Upgrading: if your program looks for `design.run`, `var` or `cad.refused` in cad's JSON to catch these, look for the new
codes too. They are listed in docs/guides/finding-codes.md.

### Printed sizes that moved

- None.
