---
title: A modulus in GPa, kPa or Pa is never taken as MPa
bump: patch
---

### Fixed

- The unit check knew MPa as its only stress, and a unit it didn't know matched anything, so a rule of 2.1 GPa could be
  used where a design said MPa, a thousand times out, with nothing said. GPa and kPa (and an American sheet's psi and ksi) are now each a unit of
  their own,
  and Pa a newton per square metre: a sum that mixes one of them with MPa, or a value in GPa whose unit says MPa, is
  listed with both units named (`adds GPa to MPa`, `"E" comes to GPa, but its unit says MPa`). Nothing is scaled for
  you: write the figure in MPa (2100 for 2.1 GPa). If a design of yours now lists such a mix, it was using a figure a
  thousand (or a million) times out. No printed size moves.
