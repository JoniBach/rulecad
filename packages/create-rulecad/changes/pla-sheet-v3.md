---
title: the tallest box frame of 3030 offered is 290 mm, as its printed brackets are a little less stiff
bump: patch
---

### Changed

- `npm create rulecad -- --machine frame --profile 3030-misumi-hfs6` offers heights to 290 mm, where it offered 300. Its
  corner brackets are printed in PLA, and the maker's newer data sheet gives PLA 4% less stiffness, so the largest box,
  800 x 800 x 300 mm, would sway 0.88 mm under a hand's push against the 0.86 it may. At 290 mm it sways 0.83 against 0.84.
  The two 2020 profiles are offered as before (#1101).

No printed size moves.

Upgrading: nothing to do. For a taller box, make one at 290 mm, change its `"inside"` by hand and add the gussets or the
brace that `cad check` names.
