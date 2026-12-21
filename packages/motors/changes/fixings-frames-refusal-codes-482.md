---
title: A screw a motor's mount cannot read keeps @rulecad/fixings' refusal code
bump: patch
---

### Changed

- A mount whose screw `@rulecad/fixings` refuses is refused with the words it always had, now carrying fixings' code,
  field and value (`fixings.name` for a name it cannot read): the words are no longer rewritten by a regular
  expression.

Upgrading: nothing to do. The words are as before. No printed size moves.
