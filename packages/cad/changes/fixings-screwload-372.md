---
title: the torque to tighten a screw in a printed thread to is half what strips it, at most
bump: patch
---
### Fixed

- `fasten.load` said to tighten a screw in a printed pilot to the preload that left the thread twice the pull, within what the seat under the head takes; with a washer, a metal part under the head or no seat material known, that was nearly what strips the thread. It now leaves the thread twice the preload and the pull together, within half what the seat takes (`screwLoad` of `@rulecad/fixings`), and the thread's margin counts the preload. A joint with no load named tightens to the least of what the seat takes and half what the thread is estimated to strip at, and `cad order` and the build page say "half what the thread strips at" where the thread sets it (`tighten.thread` in `--json`). Where two screws hold the same margin, the one pulled harder is named. If you upgrade, the torques `cad check` and `cad order` give for screws in printed threads fall, by about half under a load; under a load, a screw into a nut or an insert whose seat set its torque is tightened to half what the seat takes (an M5 button screw on PLA: 0.9 N m where it was 1.8); a torque given that clamps with more than half the thread's stripping load now warns, and some joints that passed now warn that their clamp holds the shear by friction fewer than twice over. No printed size changes.
