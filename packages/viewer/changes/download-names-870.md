---
title: a dropped file's download is named rightly, and a failed download says truly why
bump: patch
---

### Fixed

- A model dropped onto the page as `mid.stl` was downloaded as `mid.stl.stl`. It is now saved as `mid.stl` (and its
  3MF as `mid.3mf`).
- Any download that failed told the maker to "Tick fewer parts in the parts panel", even when fewer parts could not
  help, as when the download's worker did not start. The page now adds that only where the failure is one of size:
  the things picked are more than one bed takes, or the file is more than the browser could hold. Any other failure
  is said as it is, for example "No STL: the page couldn't make it (its worker failed to start)." (issue #870).

Upgrading: a page hosted from this package needs nothing new. No printed size moves.
