---
title: seatLimit keeps its own reading of whether a seat takes a full tightening, as fixings' seating() keeps a margin
bump: patch
---

### Changed

- `seatLimit`, which a castor plate and a fitting read for the most to tighten a screw to on the plastic, read
  `@rulecad/fixings`' `seating()` for whether the bare seat takes a screw tightened fully. `seating()` now holds that to
  half the strength (issue #751), and `seatLimit` already puts that margin on the torque it names, so it now asks
  whether what the seat takes at full strength covers a full tightening, as before.
- Upgrading: nothing moves: the torques it names, and the washer a castor plate is given, are as they were.
