---
title: an unknown bought part is told the few nearest names
bump: patch
---

### Fixed

- An assembly item whose `"bought"` names no bought part is refused with the name it most likely meant and at most
  four others close to it (`no bought part "bering-608" (did you mean "bearing-608"?); others close to it:
  bearing-625, bearing-6800`), and with where to look for the rest (`cad rules find <word>`). Before, the refusal
  listed every bought part of the kit, over 250 names in one line. The same names are refused as before: only the
  words change. No printed size moves.
