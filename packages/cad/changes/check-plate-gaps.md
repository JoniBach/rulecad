---
title: cad check of a plate finds two parts laid too close to print apart
bump: minor
---

### Added

- **`cad check` of a plate warns of two parts too near each other** (`plate.near`), in the words and by the limits of
  `cad plates`: the project's printer's `print_gap` and twice its `foot`, on the first layer. It looked at each part
  alone before, so two parts 0.04 mm apart passed and printed as one (#1128).
- It says so of a plate you edited by hand or wrote yourself too, each time you check it.
- Parts meant to be that near are left out, by `cad check`, `cad plates` and `cad kit` alike: the bodies of one object;
  the parts of an assembly that is no plate, also where a plate takes it as one item; and two items the plate itself
  says meet. A plate says that with `printInPlace`, a joint between them, or a fit that fastens them, lets them overlap,
  has a `min` below 0, or a `max` under what the printer needs. A fit with a `min` above 0 asks for a gap, so its `max`
  does not count.

### Changed

- `cad check` of a plate no longer says that nothing printed in place stands too near another part
  (`print.first-layer`) where two parts of the plate do, meant to or not. `cad plates` left it out already.
- `cad plates --json` no longer gives `rules.estimate` for the printer's own rules on each plate, as `cad check` of the
  plate does not. The printed text never showed it.

Upgrading: a plate you wrote or edited can gain a warning. It is not a failure, so `cad check` ends as it did. Move the
two parts apart, or say in the plate that they meet.

### Printed sizes that moved

- None.
