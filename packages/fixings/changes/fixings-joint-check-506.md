---
title: A screwed joint is checked from plain data, with no `cad` command
bump: minor
---

### Added

- `@rulecad/fixings/check`, a new subpath: `checkJoint({ screw, through, into, parts, axes })` follows each screw
  from under its head through the parts as drawn (JSCAD solids, or their faces) and says what it finds, in the kit's
  finding shape: one axis through the holes (`fasten.holes`), the parts meeting along the screw (`fasten.stack`), a
  clearance hole in each part passed (`fasten.clearance`), what holds the screw at the far end (`fasten.end`), the
  length chosen or checked (`fasten.length`), the plastic round the far hole (`fasten.wall`), the thread engaged
  (`fasten.engagement`), the seat under the head (`fasten.seat`) and a torque given (`fasten.torque`). It is the check
  the `cad` command runs for an assembly's `fasten`, moved here from cad, so a web page or a program of your own gets
  the same findings. It imports nothing of Node's own, so it runs in a browser.
- The finer pieces it is made of: `jointOf`, `screwOf`, `jointFindings`, `SCREW_STAGES`, `CODES`, `profile`,
  `holesIn` and `FASTEN` (the working figures the checks rest on, each with its source). Beams' slots and slot nuts
  come in as data, so the package still does not depend on `@rulecad/frames`.

Upgrading: nothing to do; nothing that was there changes. No printed size moves.
