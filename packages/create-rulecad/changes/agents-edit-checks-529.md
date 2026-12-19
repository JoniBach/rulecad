---
title: The new workspace's AGENTS.md says what the edit commands check
bump: patch
---

### Changed

- A new workspace's AGENTS.md (a copy of cad's) now says the edit commands refuse what the next `cad check` would
  refuse (a name, a number it cannot read, what the build's first steps refuse) and that the checks of the built parts
  are still `cad check`'s; that a pose takes `id=` for its name; that `cad remove <project>/<object> <variable>` takes a
  variable out; and that `cad new <project>/<assembly> --assembly` puts the printer in `uses`. Nothing else changes.
