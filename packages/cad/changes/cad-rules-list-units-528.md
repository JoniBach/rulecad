---
title: cad rules list and find, a short answer for a misspelt set, and drafts that read a plastic's sheet
bump: minor
---

### Added

- `cad rules list [word] [--part <part>] [--json]` prints the rule sets there are, the workspace's own and the kit's,
  by name: each set's name, part, what its file says it is and how many rules it has of each kind. A word keeps the sets
  with it in their name, part or description: `cad rules list nema --part motor` prints `nema14` and `nema17`.
  `cad rules find <word>` is the same with the word required. The table of sets in @rulecad/rules' README is now
  written from the same list (`node scripts/rules-table.mjs`), and a test fails when it falls behind the files.

### Fixed

- `cad rules draft <name> --from <sheet.pdf>` read "300 mm/s" as 300 mm, "1.24 g/cm³" as 1.24 g and "160 °C" as an
  angle, and missed every MPa and GPa figure. It now reads MPa, GPa, kPa, °C, g/cm³, kg/m³, mm/s, kJ/m² and %, never
  takes a unit followed by a slash for the bare unit ("g/10 min" is no figure in grams), and writes a figure given with
  a spread ("2680 ± 130 MPa", "+/- 130", "+- 130") as its value with the spread as its range (`low`, `high`). A
  spread is never drafted as a figure of its own, and a figure with a comma in it ("2,680 MPa", "1,24 g/cm³") is not
  drafted at all, where it was read as 680 MPa or 24 g/cm³: a comma is a thousands mark on one sheet and a decimal
  point on another, so type such a figure in yourself. On Bambu Lab's PLA Basic
  data sheet it now drafts 36 figures, among them both moduli and all four strengths, where it drafted 13. `cad help`
  says which sheets it suits.
- A rule set named in `cad rules check`, `draw` or `update` that does not exist was answered with the name of every
  set there is (over 300). It is now answered with the name it most likely meant and at most nine others close to it.

### Changed

- `cad rules draw <set>` writes its drawing to `.preview/rules/<set>.svg`, where the other commands put their
  pictures, and no longer into the folder it is run from. `--out <file>` still chooses the place. If a script of
  yours reads `<set>.svg`, read it from `.preview/rules/` or pass `--out <set>.svg`.
- A suggestion for a misspelt command, option or set counts two letters swapped as one slip, so `nema71` suggests
  `nema17`.

No printed size moves: nothing here changes a design's figures.
