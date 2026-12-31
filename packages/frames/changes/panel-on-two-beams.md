---
title: A frame with a panel lying on two of its beams is judged on buckling as a whole
bump: minor
---

### Fixed

- `frame.buckling` finds the whole frame's own factor where a panel lies on beams that make no closed bay. The panel's
  weight is spread along those beams, and the solve for buckling did not find it there, so the factor was said not to be
  found. A frame that buckles under twice its load as drawn is now warned of, and one that buckles under its load fails.

No printed size moves.
