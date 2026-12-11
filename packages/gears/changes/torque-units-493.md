---
title: A torque that shows as 0 N·m is refused, and the findings say torque in N·mm
bump: minor
---

### Changed

- `strength` and `toothStress` take torque in N·mm, as before and as every design library of the kit now does (issue
  #493). A torque under half a N·mm, which showed as "at 0 N·m" and passed a thousand times under, is refused, saying
  the unit: it is a figure in N·m given by mistake (a NEMA 17's 0.417 N·m from `@rulecad/motors`' `torque` passed
  1,560 times under PLA's strength; its `torqueNmm`, 417.2, warns, as it should).
- The findings say torque in N·mm with N·m beside it ("at 417.2 N·mm (0.417 N·m) the teeth see …"), so a small torque
  no longer prints as 0 N·m.
- `toothStress` takes a material from `@rulecad/rules` as it is: `{ modulus, poisson }`, or the rule set itself, read
  as `{ E, nu }` through `@rulecad/fea`'s `material()`.
- Upgrading: a torque given in N·m now differs from what is meant by 1,000: give N·mm (`performance(...).output.torqueNmm`
  from `@rulecad/motors`). One under half a N·mm is now refused. No printed size moves.
