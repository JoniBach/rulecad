---
title: lamina() is a pipeline of named stages over one mechanism object, with no change to what it finds
bump: patch
---

### Changed

- `lamina()` was one function of about two thousand lines, its stages closures over a dozen shared names, so a check
  could not be changed without the whole function in mind, and no stage could be run or tested alone. It is now a
  short pipeline of named stages, each a function of one mechanism object that the stages hand on and add to:
  `readSpec` (mechanism.mjs), `layOut` (layout.mjs: the parts at rest, the pins and the seats), `moves` (motion.mjs:
  every place and shape for a set of travels, the followers, a step walked), `rigidCheck`, `seatCheck` and `freeCheck`
  (rest.mjs), `statesOf`, `kinematics` and `energyCheck` (kinematics.mjs), `strainAndStops` (strain.mjs),
  `solvePhysics` and `readPhysics` (behaviour.mjs), `printStage` (print3d.mjs), `planFrames`, `beamFrames` and
  `roomCheck` (frames.mjs), the bodies' strength (bodies.mjs) and `resultOf`. The print, frame and body stages,
  which took a long list of the closure's names, now take the mechanism itself. `lamina.mjs` exports the stages for an
  editor that shows each step; they are internal to the package, not names a design may rely on (`@rulecad/flexures`
  does not export them). A test runs each stage alone, and holds five mechanisms (a latch, a pin, a shot, a flooded
  frame and one moved by the physics alone) to a snapshot of every finding and the print's mesh made before the split.

**Upgrading:** nothing to change. Every finding (its level, code, words and figures), every frame and every mesh is as
it was: the kit's bench mechanisms (the key, the wave, the latch and both launchers) give the same findings and
export the same STL files, byte for byte, and every lamina the package's own tests and the seeded defects build gives
the same result. No printed size moves. Two small things differ: `LAMINA_TIMES=1` no longer prints a `followers` line
(it came straight after `set up`, with nothing timed between them), and a workspace's kept lamina stages are worked out
once more on the first build after upgrading, as after any change to this package.
