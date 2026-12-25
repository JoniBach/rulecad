---
title: a part given no schematic place is placed automatically
bump: patch
---
### Fixed

- A part made with `mx()`, `pico()`, `hybridSwitch()` or `do35()` and given no place on the schematic was drawn there
  at no position at all: its symbol, its pins and its labels had no x and y, so the schematic's picture and KiCad file
  were wrong. Such a part is now placed automatically, in the rows a clone's parts go in, and so is any part whose
  `sch` gives no `x` and `y` (one that only names its pins, say). A switch or a diode placed this way keeps its wires
  and its nets' names, and a chip placed this way carries each net's name on its pin once.
- A net's name reads the same at every pin on the schematic: a `/` before it, as KiCad writes a net of a sheet, is left
  off at a switch and a diode as it already was at a chip placed automatically. Two chips placed automatically and
  joined by a drawn track that is in no net are now labelled at both ends; before, nothing showed the connection.

Upgrading: nothing to change. A part whose `sch` gives an `x` and a `y` stays where it was; a label that began with a
`/` loses it. Only the schematic is touched: no copper, hole or printed size moves.
