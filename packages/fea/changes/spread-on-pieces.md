---
title: A load spread along an element still lies on it once the element is cut
bump: minor
---

### Added

- `subdivide` gives each piece `cutFrom`, the names of the elements it was cut from. A spread load given to a solve of
  the cut frame may name the element as it was before, and lies on all its pieces. An element may carry `cutFrom` too.

### Fixed

- `sizing` judges buckling under a case, or a part, with a load spread along an element. It cut the elements for
  buckling and then refused the load: `names element "x1", which is not in elements`. Only the model's own loads
  followed the pieces.

No printed size moves.
