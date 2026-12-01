---
title: snap pins are held to a strain limit and heads bear on their real ring
bump: minor
---

### Changed

- `pinModel` holds a snap pin's halves to the strain their plastic may take in one brief snap, the limit an annular
  snap is held to (`fixings.snap_brief`, 70% of the yield strain, taken as strength over modulus: 1.02% for PLA). A
  new `pin.strain` finding passes or fails it, and on a fail names the longest barb that passes on that slot and the
  shortest slot that keeps the barb. The strain was worked out and printed before, never judged, so a pin bent 20 to
  40% passed. The default pins pass (`snap pin 4x6`, 0.63%).
- `seating` spreads a head's load over the flat face under it, its bearing diameter dw from its standard, where the
  rule set gives it (VDI 2230's ring), not over its whole outline or across its flats. An M3 hexagon head now bears on
  6.78 mm² round its 3.5 mm hole, where it was 14.14 mm², and an M3 cap head on 10.57 mm², where it was 14.14 mm², so
  the pressure under heads rises by about 30 to 110% and the most a seat takes falls to match. Where the rule set has
  no face (the inch sets, and the pan heads of the PT screw sets), the outline is kept and a `seating.face` warning names the missing figure. A countersunk
  head stays on its cone, and the finding says dw does not apply to it; a printed bolt's head bears on its whole face
  as drawn.

### Added

- `seating` gives `bearing`, the diameter it took the head's seat out to; a head model (`headOf`, a screw's `head`)
  gives `face`, the bearing face, where its rule set has one.

Upgrading: seats under hex, cap and button heads now take 30 to 110% more pressure, so some printed seats that passed
now warn or fail, and the torque the seat allows falls (an M3 cap head on PLA: 0.247 N·m bare, was 0.331). Snap pins
with short slots or tall barbs now fail `pin.strain`. No printed size moves.
