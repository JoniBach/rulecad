---
title: the build page says when a screw's torque is held to half what its thread strips at
bump: patch
---
### Fixed

- A step on the build page said "at most (what the seat takes)" for a torque that `cad` now holds to half what a printed thread is estimated to strip at. Where the thread sets it (`tighten.thread`), it now says "at most (half what the thread strips at)", as `cad order` does. Nothing else changes, and no printed size moves.
