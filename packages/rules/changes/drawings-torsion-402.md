---
title: Two profile drawings show the torsion constant worked out the corrected way
bump: patch
---

### Fixed

- The drawings of `profile-2020-misumi-hfs5` and `profile-2040-bosch` quote the torsion constant of the drawn outline.
  `@rulecad/frames` now works that out more exactly (thin walls came out 2 to 4% stiff), so both drawings are drawn
  again with the new figure. No printed size moves.
