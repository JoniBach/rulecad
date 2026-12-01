---
title: each metric screw head's bearing face
bump: minor
---

### Added

- The metric thread sets (M1.6 to M12) give each head's bearing face, the diameter of the flat under it that bears on
  the part (dw, at least): `head_face` from ISO 4762 (socket cap), `button_head_face` from ISO 7380-1 and
  `hex_head_face` from ISO 4017 (product grade A). The vocabulary names them, with `pan_head_face`, and `cad rules
  check` holds each between the loosest clearance hole and its head's outline. The inch sets have none yet.

Upgrading: nothing to do; `@rulecad/fixings` reads these for the pressure under a head.
