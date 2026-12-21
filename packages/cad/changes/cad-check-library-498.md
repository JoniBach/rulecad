---
title: cad check's findings come from one library function, @rulecad/cad/check, which boards and releases use too
bump: minor
---

### Added

- `@rulecad/cad/check`: what `cad check` finds, as a library. `checkObject(d, b, { set })` gives an object's
  findings (a board's included) and `checkAssembly(s, { pose, sweep })` an assembly's, each as `{ about, findings }`,
  the same as `cad check --json` prints, so a program such as a web front end or an agent's tool gets them without
  running the command and reading what it printed. They print nothing. The README's "Checks as a library" says how
  to call them.

### Changed

- The cad command put an object's findings together itself, once for an object's check, again for a board's and a
  third time for a release, and the copies had drifted. All three now come from `checkObject`.
- A board's `cad check` now warns about a variable with no rule saying why it is what it is (`var.no-rule`) and an
  object with no name (`object.no-name`), as an object's check does. A board that passed quietly may now show these
  warnings: give each variable its `rule`.
- `cad release` is refused on any finding that `cad check` fails, as its refusal ("fix the check first") always said.
  Before, it looked only at raw numbers, the print checks and a mechanism's own checks (a board's: its board checks),
  so a release went ahead past a failing schema check, fixing, seat, pin or analysis. It now runs the object's
  analyses too, as `cad check` does, so releasing an object with analyses takes as long as checking it.

Upgrading: run `cad check` before `cad release`, as before; a release it now refuses names each failing check, and
fixing what `cad check` says lets it through. No printed size moves.
