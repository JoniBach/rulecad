---
title: a machine page's torque chip counts the weight of the parts, as the check does
bump: patch
---

### Fixed

- The torque chip on a machine's page added up only the loads the assembly declared, while `cad check`'s
  `motor.torque` now also counts the weight of every part the motor moves (issue #366). The chip now reads the same
  masses the check does (the parts as drawn, the bought parts, the declared masses and the payload, which the link
  carries in `task.loads`), and a declared torque or force adds the way that makes the load worse, as in the check.
  A link made by an older `cad` carries only its declared loads, so its chip still leaves the parts' weight out. No
  printed size moves.
