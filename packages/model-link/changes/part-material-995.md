---
title: parts that are not printed, on a link's build page
bump: minor
---
### Added

- A link's build page may hold `list.unprinted`, the parts of a design that are not prints. `decode` and `encode` check
  that it is a list of objects, as they do `list.printed`. A link without one is read as before. No printed size moves.
