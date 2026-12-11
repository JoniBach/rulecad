---
title: An analysed part predicted to break warns in cad check, with or without min_safety
bump: patch
---

### Fixed

- `cad check` gave an analysed part's strength finding (`fea.strength`) only as information when its `analysis` set
  no least safety factor (`min_safety`), whatever the factor: a part whose peak stress was over its plastic's strength,
  so predicted to break, passed with a line of information. Now, without `min_safety`, a safety factor under 1 (against
  the strength, or the fatigue strength where the plastic has one) warns, saying the part is predicted to break and how
  to hold it to a factor with `min_safety`. A `min_safety` under 1 that lets such a part pass warns the same way,
  saying to raise it to 1 or more. Where the peak is beside a support or load held at a few points, the peak
  beside it is the one judged, as with `min_safety`, and the finding says so. Upgrading: a design whose analysis has
  no `min_safety` and a factor under 1 now warns in `cad check`; with a `min_safety` of 1 or more nothing changes, nor
  does a factor of 1 or more. The kit's bench lever plate (`examples/bench`, 0.917 times its strength at the full test load) now
  warns, as its README explains. No printed size moves.
