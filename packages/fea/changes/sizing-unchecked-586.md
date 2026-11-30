---
title: frame sizing names the members its stress limit could not check, and refuses options it does not use
bump: patch
---
### Fixed

- `sizing(model, o)` with a stress limit passed over, without a word, every member outside the groups whose material
  has no strength or whose section has no section modulus (so no stress is read in it): a join's rigid link, a
  panel. The result read as if the whole frame had been held to the limit. It now returns `unchecked`, each such
  member once (by the member its pieces came from) with why: `{ member: 'join 3', why: 'no strength and no section
  modulus' }`. It is empty where every member was checked, and where there is no stress limit.
- `sizing` took an option, `bounds`, that nothing read: it is now refused by name, as any other option it does not
  take.
- A choice's keys were never checked, so a misspelt `mass` (`mas`) was passed over and the choice weighed from its
  density instead. A choice now takes `name`, `section`, `material`, `mass`, `cost` and `roll`, and may carry
  `profile` and `title` for the caller's own use (`profileChoices` in @rulecad/frames gives both); any other key is
  refused by name (`fea.frame.input`), with the nearest key it takes.

Upgrading: a call that passed `bounds`, or a choice with a key other than these, is now refused: take it out (it was
never read). Nothing else changes, and no printed size moves.
