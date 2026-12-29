---
title: the README's PLA figures follow the newest edition of its maker's sheet
bump: patch
---

### Changed

- The README's examples are worked out again with PLA at 2,580 MPa and 35 MPa (they were 2,680 and 39). PLA's strain limit
  as `flexureMaterial` gives it is now 0.90%, where it was 0.97%. So a flexure in PLA moves 7% less before its limit, and
  is 4% softer. The models themselves are the same (#1101).
- A part `size` works out from PLA can come out longer, or have no size left. The README's constant-force trigger did at
  5 N, so its example now asks for 4.5 N: that leaf is 105 mm long, where the old figures made it 100.
- The refusal of a modulus in GPa names PLA's new modulus: "E is in MPa: 2580 for PLA, not 2.58".

Upgrading: nothing to change in the library. A flexure whose material is read from the `pla` set may newly fail its
strain once you take the new set. Make its leaf longer or thinner, or let it move less. No size moves unless you size it
from the set: a size worked out from PLA's modulus or strain limit then follows it.
