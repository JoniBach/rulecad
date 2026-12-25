---
title: cad plates never takes an object's name for a plate, and a filament's AMS slot is held to 1 to 16
bump: minor
---

### Changed

- A filament's AMS slot (`filaments.<name>.slot` in `project.json`) is a whole number from 1 to 16, the slots a 3MF
  can name. `cad set <project> filaments.legend.slot=99` is refused (`should be at most 16 (got 99)`), and `cad check`
  of an object or an assembly fails, with code `schema`, in a project whose file holds a slot outside that range.
  Before, the schema said "1 to 16" in words only: `cad set` wrote slot 99 or 0 and `cad check` passed. `cad export` then
  refused a part in slot 99, and put one in slot 0 in the base filament's slot without a word.

### Fixed

- `cad plates` (and `cad kit`, which lays out the plates) never names a plate as an object of the project is named.
  A plate is `<assembly>-<filament>-<n>`: where an object has that name, the next free number is taken, and a plate
  written before the object took its name is packed again under a free name, its old file removed, whether or not a
  part on it changed. Before, the plate was written beside the object, and every command given the name then refused
  it (`name.clash`).

Upgrading: a project whose `project.json` gives a filament a slot that is not a whole number from 1 to 16 now fails
`cad check`. Set the slot to the AMS slot the filament is in (`cad set <project> filaments.<name>.slot=2`; where
several are wrong, set them all in one command). No other design's check changes, and no printed size moves.
