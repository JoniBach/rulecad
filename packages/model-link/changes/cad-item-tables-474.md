---
title: One table of joint types, JOINTS, and jointType to look a type up safely
bump: minor
---

### Added

- `JOINTS`: what each joint type means, in one table: its values (`dofs`), how it moves its child (`matrix`), whether a
  motor or a load works on it as a turn or a slide (`drive`), the names of a ball's values (`axes`), the fields it
  needs (a path joint's `path`) and the range a path sets. `jointMatrix`, the field table that checks a link, and
  `@rulecad/cad` all read it, so a new joint type is an entry there and its tests (#474).
- `jointType(name)`: a type's entry, or nothing where the name is not one of the table's own entries. A link is data
  from anyone: a type such as `"__proto__"`, `"constructor"` or `"toString"`, or one that is not text, names no type.

### Changed

- `DOFS` is now read from `JOINTS`: the same names and values as before.

Upgrading: nothing to do. Links read and written are the same, and a link with a joint type that is not in the table
is refused with the same message as before. No printed size moves.
