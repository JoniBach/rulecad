---
title: fastening checks tell a material's class the one way the kit does
bump: patch
---

### Fixed

- The fastening checks (`fasten`) told a beam's class by its stiffness with their own copy of the 20 GPa and 100 GPa
  steps; they now use @rulecad/fixings' own, so the two cannot drift apart. A part's material is read as
  @rulecad/fixings reads it, which now knows a few other names for the kit's metals: a part made of `6061-T6`,
  `7075-T6`, `stainless` (or `stainless steel`: the fastening checks read a material's first word), `304` or `S275JR`
  is read as the aluminium or steel it is (the engagement rule for that class), where it was taken for an unknown
  plastic. That can change the thread a
  fastening asks of such a part (2 diameters in aluminium and 1 in steel, where 2.5 were asked).

**Upgrading:** nothing to do for a design whose parts are printed or name a kit material; the kit's own designs do not
change.
