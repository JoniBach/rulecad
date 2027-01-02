---
title: Values set on an item that is an assembly reach the parts inside it
bump: minor
---

### Added

- An item that is an assembly takes `set` and `from`, each value named by the item inside and its variable
  (`"set": { "foot.w": 16 }`), through as many assemblies as there are. A pose sets the same names
  (`"left.foot.w": 18`), and so does `--set left.foot.w=18` (#1183).
- `cad add item --assembly` with `--set`, and `cad set`, hold such a value to the variable it names, and `cad remove`
  of a variable finds it. `cad remove` finds a variable an item gives with `from` too.
- The guide says which value wins where several give one: [Fits and placing](docs/fits.md).

### Fixed

- `set` and `from` on an item that is an assembly, and a pose's value for a part inside one, were read and dropped: the
  part came out at its usual size, and `cad check` passed. They now reach the part, its plate, the cut list and the
  shopping list.
- A pose that works a variable out from itself (`"spring.travel": "spring.travel + 5"`) added to it twice. It now reads
  the variable as it is at rest.
- An optimisation placed in an assembly (`"in"`) no longer refuses to read it where an assembly inside that one draws
  the same problem.

### Changed

- A value that goes nowhere is refused (`assembly.set`), where it was passed over: a name nothing inside has, a value
  out of the variable's range, a pose's value for an item that is not there, and a `set`, `from`, `variant` or layout's
  value on an item whose kind does not read it (a `set` on a beam).

Upgrading: look for items with both `"assembly"` and `"set"` or `"from"`. Each now does what it says, so the parts inside
can change size, or `cad check` refuses the value and says how to put it right.

### Printed sizes that moved

- Only in a design with such a value, or such a pose: the part takes the size it was given. No object or assembly of
  the kit's examples has one, and none of their parts moved.
