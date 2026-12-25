---
title: one spelling for each unit, and derived said in full
bump: minor
---
### Changed

- The kit's sets write each unit one way. The softening point of eight plastics (`abs`, `asa`, `asa-polylite`,
  `pa_cf`, `petg`, `petg-polylite`, `pla`, `pla-prusament`) is in `degC`, where it was in `°C`; the overhang of the
  four printers (`x1c`, `p1s`, `mk4`, `ender3-v3`) and the four row tilts of `oem` are in `deg`, where they were in
  `°`, as the motors, drivers and threads already wrote them. Every Poisson's ratio has `"unit": ""`: 23 material sets
  gave it no unit key, and the two wheels an empty one. No figure changes.
- The README's "How far to trust a value" says both things `derived` is used for: a figure worked out from other
  figures (a Poisson's ratio from a sheet's two moduli, a printed slot from its nuts and the printer's rules), or one
  read off someone else's model. It said only the second. The README has a paragraph on units.

### Added

- `vocabulary.json` has `spellings`, the data sheet's ways of writing two of its units (`"°C": "degC"`, `"°": "deg"`).
  Both stay in `units`, so a set of your own that keeps a sheet's `°C` or `°` passes `cad rules check` as before.
- `%`, `mm/s` and `kJ/m²` are in the vocabulary's `units`. A plastic's data sheet gives them and
  `cad rules draft --from` reads them, but `cad rules check` failed a draft that kept one (`rules.unit`).

Upgrading: a program that compares a rule's unit as text sees `degC` and `deg` where it saw `°C` and `°`, and `""`
where a Poisson's ratio had none. Expressions and designs read the sets as before: `°` and `deg` are one unit to the
unit check, and a copy of a set in your workspace's `rules/` is read as it is. No printed size moves.
