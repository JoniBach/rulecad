---
title: The screwed-joint check refuses with a code
bump: patch
---

### Changed

- `checkJoint` and the other functions of `@rulecad/fixings/check` refuse a joint with a `code` (`fixings.input`,
  `fixings.name`, `fixings.kind` or `fixings.fit`), the `field` refused and the value it `got`, as the rest of the
  package has since 0.7.0. The words are as they were.

Upgrading: nothing to do. No printed size moves.
