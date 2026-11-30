---
title: the build page says "half what the seat takes" for a seat's torque
bump: patch
---

### Fixed

- A step on the build page said a screw was tightened "at most (what the seat takes)", where `cad` now tightens it to
  half what the seat under its head takes, as it does under a load. It now says "at most (half what the seat takes)",
  as `cad order` does.

Upgrading: nothing to do. No printed size moves.
