---
title: printable(model, printer), as every library's
bump: minor
---

### Changed

- `printable(model, printer)` takes a printer second, as every library's `printable` does (#490). The findings are
  still judged for the printer the model was made with (`holeModel(m, { printer })`), so a printer given here is not
  read; one that is not an object is refused (code `fixings.input`).
- The seats draw with @rulecad/shapes' new names for its cutters, `countersinkCut` and `nutPocketCut` (the same
  cutters). fixings' own `countersink`, `nutPocket` and `nutTrap`, which take a thread by name, keep their names.

Upgrading: nothing to do. No printed size moves.
