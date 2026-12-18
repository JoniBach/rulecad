---
title: a typo in a rule's expression is refused, any rule set can be read by its name, and loose values are refused
bump: minor
---
### Changed

- A rule with no unit whose value reads as an expression, such as `"lnie * 3"`, and names something that isn't there
  is now refused (`var.unknown`, with the rule's path and the nearest name: `did you mean "line"?`). It used to be
  kept as the text `"lnie * 3"`, which a design then drew with as a number. One that calls a function with the
  wrong number of values (`"sind(30, 99)"`) is refused too. Words stay text as before: one word
  (`"radial"`, `"t-slot"`, `"A2-70"`) or words that don't read as an expression (`"Bambu Lab"`, a pinout). An
  expression that reads a rule holding text now says so: `"printer.kind" is text ("radial"), not a number` (`var.text`).
- A value set from outside (`--set`, a variant) must be a number or a number written in figures. An empty value,
  `true` or `" 0x5 "` was read as 0, 1 or 5; it is now refused as out of range (`set.range`).
- `__proto__`, `constructor` and `prototype` can no longer name a variable, a rule or a rule set in use (`var.name`).
- `sind`, `cosd` and `tand` take one value, `round` one or two, `min` and `max` one or more: `sind(30, 99)` used to
  ignore the 99 and is now refused. `round(x, 0)` says its step is 0, rather than "is not a finite number".
- The unit check reads units of several parts (`N m`, `N/mm`, `g/cm³`) and powers (`mm⁴`, `mm4`), and `MPa` as a
  newton per square millimetre, so a stress added to a length is listed (it passed before), and a force over an area
  given in MPa no longer is. `cad check` shows these as warnings. A unit with a part the check doesn't know
  (`mm/min`, `W/mK`) is still held whole, as before, so it differs from `mm` or `W`.

### Added

- A rule set whose name has hyphens or starts with a digit is read in an expression as written:
  `pla-prusament.strength_z` and `28byj48.shaft_diameter` (which could not be read at all). The older
  `pla_prusament.strength_z` still reads. With such a set in `uses`, a `-` touching its name is part of the name: to
  subtract, put spaces round the minus.
- Two rule sets in `uses` whose names differ only by `-` and `_` are refused (`rules.clash`), as an expression could
  not tell them apart.
- An expression over 10,000 characters, or nested more than 200 deep, is refused (`var.too-long`) instead of
  overflowing the stack.
- `evaluate` and `unitsOf` take a third argument, `{ sets }`, the rule sets' names to read as written.

Upgrading: the kit's own rule sets, examples and templates resolve to the same values as before. A rule set of your
own that relied on a typo-like expression being kept as text, a `--set` of an empty value, or a variable named
`constructor`, now gets a coded error that says what to change. No printed size moves.
