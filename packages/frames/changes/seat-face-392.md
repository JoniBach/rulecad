---
title: torques for screws into an end read the head's bearing face
bump: patch
---

### Fixed

- The most torque a part screwed into a beam's end gives for its screw (`fitting.torque`, and a castor plate's
  `fitting.seat`) falls by about a quarter, as `@rulecad/fixings`' `seating` now spreads the head's load over the flat
  face under it (its bearing diameter, dw) rather than its whole outline: an M5 cap on a PLA foot, 0.5 N·m (was 0.62);
  an M6 cap bare on a castor plate, 0.79 N·m (was 1.01). A castor plate's washered bolts are unchanged.

Upgrading: tighten printed feet's and castor plates' screws to the new, lower figure. No printed size moves.
