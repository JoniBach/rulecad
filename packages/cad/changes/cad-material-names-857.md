---
title: The screw check reads a part's whole material name, and says when it does not know it
bump: patch
---

### Fixed

- `cad check`'s screw check (`fasten`) read only the first word of a part's own material name: a base of
  "mild steel" was read as "mild", which is no material, and was then judged as plastic without a word, so its tapped
  thread was held to 2.5 diameters of engagement and its seat to a plastic's strength. It now reads the whole name
  ("mild steel" is steel), then any word in it ("aluminium 6061" and "aluminium-6061" are al6061, "Stainless steel
  304" is ss304), a word that names a material ahead of one that names only a class.

### Added

- `fasten.material` warns, once for each part, where a part's own material name is none the screw check knows, or its
  words name two classes ("aluminium on steel"): it says the part's thread and seat are judged as plastic, and which
  names it knows.

Upgrading: a part whose material name was read by its first word alone may now be judged as the metal it is: its
screw may be chosen shorter (steel asks one diameter of thread, plastic two and a half) and its engagement passes
where it warned. A design with an unknown material name gets a new warning. The project's own plastic is read as
before. No printed size moves.
