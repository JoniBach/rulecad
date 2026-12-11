---
title: Files are held to every rule their schemas give, and a malformed assembly is refused by file and field
bump: minor
---

### Fixed

- The schema check skipped eight of the rules the schemas use (one of several forms, least and most values, a value
  above a limit, at least one entry, not empty, a fixed value, no entry twice), so out-of-range numbers and misspelt
  keys passed: `frame.join: 5`, `frame.shelves: -3`, a guide's `carriages: 99`, a problem's `space: 42` or
  `space: { at, sise }`, an object's `version: "1.2.3abc"`. Each now fails `cad check` with its field named, and the
  edit commands (`cad set`, `cad add`) refuse it. A test fails on any rule in a schema that the check does not apply.
- The assembly schema refused keys the code reads and the README documents: a loop's `tolerance` and a motor's
  `deflection` now check clean, and a fasten needs only `screw` and `into` (a set screw has no `through`).
- An assembly or a problem is read against its schema before anything is built from it: a list written as one entry,
  an empty entry, a value of the wrong kind or out of range, or a key it needs left out is refused naming the file and
  field, where it used to end in a JavaScript error naming neither. A key the schema does not list still fails
  `cad check` beside the other findings, and is left to the build. An expression that comes to no number names the
  field it was read from (`joint j: min`).
- The assembly schema takes a fit's `silent`, which the check reads.
- Two items, joints or wires of one id in an assembly are refused, naming both entries (`assembly.ids`); two joints
  of one id used to turn together.
- A repeat of fewer than 1 copy, and `cad check --sweep --steps` of less than 1 or not a whole number, are refused.
- A variable in another length unit than mm (`in`, `inch`, `cm`, `m`, `ft`) was drawn as that many millimetres. It
  now fails `cad check`, saying the value in mm to write (10 in is 254 mm); a unit one letter off a known one
  (`mmm`) warns. A word that labels a count (keys, pins) passes as before.

### Changed

- Upgrading: files that passed before and now fail are those with a number outside its schema's range, a misspelt
  key inside a frame's `join`, `printed` or a problem's `space`, an object `version` with anything after its third
  number, a rule set in `uses` that is not a plain name, a length unit other than mm, or a repeated id. Each fails
  naming its file and field: change what it names. None of the kit's examples or templates is among them. No printed
  size moves, except that a design whose lengths were written in inches or centimetres must now be written in mm.
