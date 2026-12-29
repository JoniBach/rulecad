---
title: the pla set reads the newest edition of its maker's sheet, V3.0
bump: minor
---

### Changed

- **A PLA part near its limit may newly fail or be warned.** The `pla` set took its figures from edition V2.0 of Bambu
  Lab's PLA Basic data sheet. The maker's newest edition, V3.0, gives lower ones, and the set now takes all of the
  sheet's figures from it:

  | Rule | Before (V2.0) | Now (V3.0) | Change |
  |---|---|---|---|
  | `pla.strength`, along the layers | 39 MPa (37 to 41) | 35 MPa (31 to 39) | 10% weaker |
  | `pla.strength_z`, across the layers | 35 MPa (32 to 38) | 31 MPa (28 to 34) | 11% weaker |
  | `pla.modulus`, along the layers | 2,680 MPa (2,550 to 2,810) | 2,580 MPa (2,360 to 2,800) | 4% softer |
  | `pla.modulus_z`, across the layers | 2,160 MPa (2,070 to 2,250) | 2,060 MPa (1,890 to 2,230) | 5% softer |

  Its density (1.24 g/cm³) and its softening point (57 °C) are the same in both editions. Each figure names the edition,
  its page, its address and the day it was read (#1101).
- `pins.filament_diameter` names the same edition, page 1. It is still 1.75 mm.
- A PLA part's margin on its strength falls by 10% along its layers and 11% across them. It bends or sags 4% to 5% more.
  The strain it may see, its strength over its modulus, falls from 1.46% to 1.36%.
- The set says what the sheet's specimens were: printed solid, then annealed and dried at 55 °C for 8 hours. A part
  straight off the printer is neither, and the sheet does not say how much weaker it may be.
- What the printed slots' lips hold in PLA is worked out again: `slot-3-printed-1515` 702 N (it was 793),
  `slot-6-printed-2020` 566 N (639), `slot-8-printed-3030` 1036 N (1170) and `slot-8-printed-4040` 3016 N (3405).

No size in a rule set moves. A part whose size is worked out from PLA's strength or stiffness can come out different, most
often thicker: the notes of fixings and frames list what moved there. A layout `cad optimise` finds under a limit such as
`pla.strength / 3` comes out a little heavier. One found for a set volume keeps its shape.

Upgrading: a workspace keeps its own copy of the set, so nothing changes in it until you take the new one. `npx cad rules
check` names the four figures, and `npx cad rules update pla` takes them. Then check your PLA designs again. If one newly
fails, it had less than about 13% to spare: make it thicker where the finding says, lighten its load, or print it in a
stronger plastic. If you have measured your own prints, keep your figures: a rule of kind `measured` is yours. A PLA part you have
already printed is no weaker than it was.
