---
title: smoothing keeps clear of an unplated slot by its shape
bump: patch
---

### Fixed

- **Smoothing measures an unplated slot along its whole length, turned as it is (#1138).** It took one for a round hole.
  A track could be pulled over the slot's end, or kept further from its side than it need be.

Upgrading: nothing to change. Tracks beside round holes stay as they were.
