---
title: A load spread along an element still lies on it once the element is cut
bump: minor
---

### Added

- `subdivide` gives each piece `cutFrom`, the names of the elements it was cut from. A spread load given to a solve of
  the cut frame may name the element as it was before, and lies on all its pieces. An element may carry `cutFrom` too:
  a list of names, none of them an element still in the frame, or it is refused (`fea.frame.input`).

### Fixed

- `sizing` judges buckling under a case, or a part, with a load spread along an element. It cut the elements for
  buckling and then refused the load: `names element "x1", which is not in elements`. Only the model's own loads
  followed the pieces.
- `subdivide` gives no name twice. The pieces of an element `x`, and the nodes made in it, are named `x/1` and on. Where
  a frame had an element or a node `x/1` already, a load that named it went on the piece of `x`, and a node by that name
  was written over. Buckling and sizing could pass a frame that fails. In such a frame the new names are now `x//1` and
  on. Every other frame's names are as before. Two elements of one name are now refused by `subdivide` itself.

No printed size moves.
