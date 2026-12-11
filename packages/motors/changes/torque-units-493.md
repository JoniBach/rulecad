---
title: performance() gives torque in N·mm beside N·m
bump: minor
---

### Added

- `performance()` gives `torqueNmm` beside `torque`, at the output and at the motor: the same figure in N·mm, the unit of
  every torque in the kit's design libraries (`@rulecad/gears`, `@rulecad/flexures`, `@rulecad/fixings`), to hand to
  them as it is (issue #493). Handed `torque`, in N·m, a NEMA 17's 0.417 passed gears' strength 1,560 times under;
  `torqueNmm`, 417.2, gives the right verdict.
- Upgrading: `torque` stays in N·m, as data sheets and the rule sets give it. Code that handed `torque` to another
  package was a thousand times out: hand it `torqueNmm`. No printed size moves.
