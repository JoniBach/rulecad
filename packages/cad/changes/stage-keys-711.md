---
title: kept results follow the solver and the kit's figures
bump: patch
---

### Fixed

- A finite-element result cad keeps (a printed clip's stress, a bent link's, a motor mount's, in `.cache/clip`,
  `.cache/link` and `.cache/mount`) was kept by its inputs and a number raised by hand, not by the code of
  `@rulecad/fea` that works it out: a fix to the solver reached a workspace only if someone remembered to raise the
  number. Each is now kept by that code too (without its comments and blank lines, so rewording a comment keeps it),
  and a new `@rulecad/fea` works them out again.
- A kept build was kept by the code of the helper packages a design calls, but not by the kit's rule sets those
  packages read their figures from (`@rulecad/rules`: a thread's, a pin's, a magnet's, a motor's, a profile's): a
  release of `@rulecad/rules` that corrected a figure left a design that used it built with the old one. A build is
  now kept by those rule sets too, so a corrected figure builds it again. A flat mechanism's slow stages
  (`.cache/stages`) read no kit figure, so they are kept as before, and a test now holds them so.

For someone upgrading: no finding changes and no printed size moves. Kept builds and kept finite-element results are
worked out again once after the upgrade (a clip's, a link's or a mount's check takes its seconds once more); a flat
mechanism's kept stages are not.
