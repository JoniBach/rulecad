---
title: cad machine writes the acceleration cad check plans, and refuses an arm whose motors stall
bump: minor
---

### Fixed

- `cad machine` (and `cad plot`, which reads the machine description) wrote 500 mm/s² as the task's acceleration
  whenever the task gave none, although `cad check` plans it from the motors' limits (`task.time`: "planned at 14483").
  The check wrote its plan onto the built assembly and `cad machine` never runs the check, so the description handed to
  the firmware ignored what the motors can do, even when every motor stalls. Both now read one function that works the
  plan out (lib/loads.mjs `plannedAccel`), and the description carries the same figure as the check.
- The motor diagram beside the preview (`cad preview`, lib/motorsvg.mjs) left a belt's push out of what the motor works
  against: it now counts it, as `motor.torque` does.
- The frame's `frame.frequency` reads the planned acceleration for the task's moves wherever it is worked out (`cad
  size` too), not only after the motor checks had run; its source now says "the acceleration its motors are planned at"
  where the task gives no `accel`.

### Changed

- `cad machine` refuses an assembly whose motors stall (`motor.accel` fails), naming the joints: there is no machine to
  describe. Give it a stronger motor, more reduction or a lighter load.
- The checks that work out loads write nothing on the assembly any more: a belt's push (lib/belts.mjs `beltLoads`), the
  joints' loads and the links' drop (lib/loads.mjs `loadChecks`), the planned acceleration and each rail guide's beam
  sag from the frame's solve (lib/framecheck.mjs `frameChecks`) are returned and handed to the checks that read them, so the findings are the same whichever check runs first. For code that calls cad's library:
  `beltLoads` returns `{ loads, guides, stretch }` instead of adding to `motion.loads` and the guides; `motorChecks` and
  `guideFindings` take it as their last argument (required when the assembly has a belt guide); `loadChecks` returns
  `{ jointLoads, deflection, plan }`; `accelChecks` returns the plan; `frameChecks` also returns `guideSag`, which
  `guideBudgetFindings` takes as its last argument; `taskChecks` and `accuracyOf` take `{ deflection, stretch,
  guideSag }`, and `terms` takes `stretch` and `guideSag`; `gripChecks` takes `{ accel }`.
- Upgrading: a machine description made with no `task.accel` now carries the planned acceleration in place of 500
  mm/s², so step files made from it move faster or slower to match the motors: set `task.accel` to keep a figure of
  your own. `cad check`'s findings do not change (the kit's 31 bench examples give the same findings, figure for figure),
  except `frame.frequency`'s source line above. No printed size moves.
