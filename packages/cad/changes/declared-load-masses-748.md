---
title: A declared load's mass is counted in joint.moment, link.deflection and the carriage checks, as in the motor checks
bump: patch
---

### Fixed

- A load an assembly declares with a mass (`"loads": [{ "mass": 2, "at": "fore.tip" }]`, a tool on an arm's end) was
  counted by the motor checks but not by `joint.moment` (what a joint's bearings or printed clips take) or
  `link.deflection` (how far the links bend): those counted the parts and the task's payload only, so a bearing or an
  arm that was fine bare passed however heavy the declared load. All of them, and the guides' carriage checks, now read
  one list of masses (the parts as drawn, the bought parts, each load declared with a mass, and the task's payload less
  what is declared at the tool, so it is counted once), and each finding says what it counted: `counted: the parts' own
  412 g, 2000 g declared, 100 g of payload`, with the same figures under `values.counted`. A guide's carriage now also
  counts the task's payload, which it left out before. The joint checks now read the parts' centres at the pose the
  parts were built at, as the motor checks do (they read them at the assembly's `pose` before, which differs only when a
  check is run at another pose).
- Upgrading: where an assembly declares a load with a mass, `joint.moment`'s force and tipping moment, `link.deflection`'s
  drop at the tool and `assembly.frequency` rise, and a joint that passed may now warn or fail: give it a stouter
  bearing, or a lighter load. Where a load is declared at the tool and the task also gives a payload, the payload is no
  longer counted on top of it. No printed size moves.
