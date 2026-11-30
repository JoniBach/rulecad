---
title: Every metal and plastic set gives its expansion; ABS gives its softening point
bump: minor
---
### Added

- An `expansion` rule (how much it grows for each degree it warms, 1/K) in every set of the kit's alloys and plastics
  (#367): the aluminium alloys from Hydro's and item's data sheets (6063 23.5, 6060 23.4, 6005A 23.3, item's 23.6 x
  10⁻⁶ /K), 6061 and 7075 (23.6), 304 stainless (17.3) and Ti-6Al-4V (8.6) as widely quoted (community), S275 from
  EN 1993-1-1 (12); the plastics as estimates, since no maker's sheet gives one: PLA 68, PETG 60, ABS and ASA 90, TPU
  150, carbon-filled nylon 23 x 10⁻⁶ /K. Printed parts vary with their layers and infill: measure your own where it
  matters.
- `abs.softening`: 100 °C, the heat deflection temperature (ISO 75 at 0.45 MPa) from Polymaker's PolyLite ABS sheet.

Upgrading: nothing to change. `@rulecad/cad`'s `frame.heat` reads these figures, so a frame's growth now follows each
beam's own material. No printed size moves.
