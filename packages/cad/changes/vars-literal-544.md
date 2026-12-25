---
title: cad check says how many of a design's variables are bare numbers
bump: minor
---

### Added

- `cad check` of a design prints one more note: how many of its variables are bare numbers, typed into the design, out
  of all of them, such as `26 of 37 variables are bare numbers`. A sum of numbers alone (`1 / 3`) is counted too. A
  variable worked out from a rule set or from other variables is not, nor is a number that gives its own `source`. The
  finding is `vars.literal`, always a note (`info`), never a warning or a failure, with `values: { literal, total }`.
  A figure two designs share belongs in a rule set, with its kind and source; the notes for AI agents (`AGENTS.md`)
  now say so.

Upgrading: a program that counts a check's notes sees one more for each design with variables. No printed size moves.
