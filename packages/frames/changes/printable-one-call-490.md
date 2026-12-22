---
title: printable(model, printer), as every library's
bump: minor
---

### Changed

- `printable(model, printer)` takes a printer second, as every library's `printable` does (#490). A printed beam's
  findings are still the ones its model was made with, so a printer given here is not read; one that is not an object
  is refused (code `frames.input`).

Upgrading: nothing to do. No printed size moves.
