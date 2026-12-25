---
title: widths that are not numbers refused, decals left out
bump: minor
---
### Added

- Refusals carry a code for programs (`layout.input`, `layout.kle`), with the field refused and what it got; the codes
  are listed in `@rulecad/keyboard-layout/codes`.

### Changed

- A key width that is not a number above 0 is refused, naming the key (#547). A width written as text (`["Tab", "1.5"]`)
  used to join onto the positions as text, and 0 or less put keys on top of each other. A gap that is not a number, a
  key or row of the wrong kind, and a layout with no `rows` list are refused too.
- `width({ rows: [] })` is 0; it was minus infinity.

### Fixed

- `fromKLE` leaves out decals (text or pictures on the case) and ghosted keys, keeps their space as a gap, and says how
  many in `notes`; they came across as keys.
- `fromKLE` reads raw data whose legends hold a comma, a word and a colon (`"x, y: z"`); it said the text was not
  keyboard-layout-editor data.

Upgrading: write widths in a hand-written layout as numbers (`1.5`, not `"1.5"`). A layout whose widths were numbers
gives the same positions, so no printed size moves.
