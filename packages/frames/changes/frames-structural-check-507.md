---
title: A frame's structural check from plain data, with no `cad` command
bump: minor
---

### Added

- `@rulecad/frames/check`, a new subpath: `checkFrame(input, options)` solves a frame given as plain data (its beams
  placed, the joins between them with their springs, where it is held, its feet, and the items and loads it carries)
  and says what it finds, in the kit's finding shape: what it is solved as (`frame.solve`), the sag at each load,
  point, guide and along each beam (`frame.deflection`), the stress in each beam and at each join with a printed
  fitting (`frame.stress`), buckling (`frame.buckling`), tipping over on its feet (`frame.tip`), racking under a side
  push and what bracing would do (`frame.rack`), and its lowest modes (`frame.frequency`). It is the check the `cad`
  command runs on an assembly's frame, moved here from cad, so a web page or a program of your own gets the same
  findings. It imports nothing of Node's own, so it runs in a browser.
- The finer pieces it is made of: `structuralModel` (the frame's model for `@rulecad/fea/frame`) and its steps,
  `frameChecks`, `solveAll`, `rackOf`, `tipOf`, `frameMode` and `frameShape` with their pictures, `baysOf`, and
  `FRAME_CHECK` and `SHEET_STIFFNESS` (the working figures, each with its source). A frame that is no frame (a join to a beam
  it has not, or placed off its beam, a guide's travel not above 0 long), or an option that is not a number above 0,
  is refused with `frames.input`, naming the field.

Upgrading: nothing to do; nothing that was there changes. No printed size moves.
