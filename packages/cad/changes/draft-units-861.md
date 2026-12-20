---
title: cad rules draft writes GPa and kPa as MPa, Ω as ohm, and keeps both ends of a range
bump: patch
---

### Fixed

- `cad rules draft <name> --from <sheet.pdf>` wrote a figure in the unit the sheet gave it, so a modulus of 2.1 GPa,
  a pressure in kPa or a resistance in Ω went into the draft in a unit the kit's rule sets don't use, and every fresh
  draft was flagged until a person converted it. It now writes GPa and kPa as MPa (2.1 GPa is 2100 MPa, to the
  figure's own places) and Ω as ohm; the draft's rule says what the sheet had ("the sheet's 2.1 GPa, written in MPa").
- A range on a sheet, "190-230 °C", "190 – 230 °C" or "-40 to 85 °C", was read as its upper end alone. It is now
  drafted with low and high as its two ends and its middle as the value, as a spread (± 130) already was.

If you compare a draft's figures with an earlier draft of the same sheet, a figure in GPa or kPa is now in MPa and a
range has a middle value and both ends. Published rule sets are not changed. No printed size moves.
