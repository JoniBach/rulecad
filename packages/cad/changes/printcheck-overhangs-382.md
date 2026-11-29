---
title: cad check shows printcheck's overhang and hole findings
bump: patch
---
### Changed

- `cad check` and the viewer show printcheck's new findings (#382): a sloped overhang is reported however many bridges
  the part has elsewhere, a counterbore or stepped hole opening on the bed warns as a ledge as wide as its ring, and
  the overhang ticks read "no sloped overhangs past 45°; flat undersides are checked on their own", or become a note
  (`·`) when a ledge, a bridge too wide or an underside in mid-air is found. The tutorial shows the new wording.
  Designs like these that passed may now warn; no printed size moves.
