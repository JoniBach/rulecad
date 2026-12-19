---
title: each beam operation is one table entry, and an access hole serves a set screw's key
bump: minor
---

### Changed

- Each of a beam's operations (`OPS`) now carries its work, the function that sizes it, writes its line on the cut
  sheet and its findings, so a new operation is one entry, and the holes across a beam (access, drill, counterbore) are
  sized from one table. An operation named as one of an object's own names (`op: 'constructor'`) is refused by name,
  "no operation", where it stopped with a JavaScript error. Every operation gives the sizes, lines and findings it did.
  `OPS` is frozen: a design that added an operation to it by hand now gets an error (none in the kit does).
- An access hole's head is read from @rulecad/fixings' `HEAD_KEYS`, where frames kept its own copy of the list, so a
  set screw (`head: 'set'`, sized for its `set_screw_key`) is now taken as well as cap, button and countersunk; the
  message refusing another head lists set with them.

**Upgrading:** nothing to do. No check's verdict and no cut or printed size moves.
