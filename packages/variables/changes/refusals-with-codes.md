---
title: what evaluate and checkName refuse carries a code
bump: minor
---

### Added

- **Every refusal carries a code.** What `evaluate` and `checkName` refuse, called on their own, now carries a `code`,
  the `field` refused and the value it `got`: `var.expression`, `var.unknown`, `var.list`, `var.text`, `var.too-long`
  and `var.choice`. Most were a plain `Error` with none. The words are the same (#1002).
- `var.choice` is new: a name or text variable is given a value it may not hold.
- `refuse(code, text, { field, got })`, the helper that throws a refusal, the same as `@rulecad/fea`'s.

### Changed

- `resolve` keeps every code it gave. Two faults it gave none for now have one: a variable's wrong choice
  (`var.choice`), and an expression that uses a list as a number (`var.list`).
- A function handed nothing, or no options object (`null`), refuses it by name with `var.input`. Each stopped with a
  JavaScript error, such as "Cannot read properties of null", which named nothing.

### Fixed

- A sum or product of thousands of parts could stop with "Maximum call stack size exceeded" where there is little stack,
  as on macOS or in a browser. It is now worked out along its length. No value changes.

Upgrading: nothing to do. If your code tells one of these errors by its words, use its `code`.

### Printed sizes that moved

- None.
