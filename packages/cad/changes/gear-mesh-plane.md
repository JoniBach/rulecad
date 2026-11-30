---
title: a gear mesh fails when the two gears' teeth sit at different heights along their axes
bump: patch
---

### Fixed

- `cad check` measured a spur, internal or rack mesh only across the axes, so a gear anchored at the wrong height (the
  wrong face, a missing spacer, the wrong step of a compound gear) still got a full contact ratio and a clean sweep
  although its teeth never touched the other gear's. It now finds each gear's teeth in its drawn parts (the points on
  its tip circle, or a rack's tip line) and says how much of the faces meet, as `mesh.face`: "faces overlap X of Y mm",
  Y the narrower face. 80 % of the narrower face or more passes, 50 to 80 % warns, less fails. A gear whose teeth are
  not found where its mesh says (drawn with another module, tooth count or shift) gets a warning that the overlap is
  unchecked. Worm, bevel and planetary meshes are unchanged.

Upgrading: a drawn gear train whose faces only partly overlap now warns or fails where it passed before: move the gear
along its axis until the faces line up. No printed size moves.
