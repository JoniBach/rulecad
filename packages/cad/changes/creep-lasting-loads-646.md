---
title: a printed beam is not failed after creep on a push that lasts a moment
bump: patch
---

### Fixed

- The sag after creep of a printed beam (`frame.deflection`), and of a beam tried printed (`beam.printable`), is worked
  out under the loads that last: the weights, and a load `"loads"` says on a joint. A belt's push or a motor's reaction
  while it accelerates, and in `beam.printable` a motor stalled against its stop, last a moment, yet were taken as held
  for months, so a beam could fail on them (issue #646). They still count in the sag at once, the stress and the
  buckling. The findings say what is left out.

Upgrading: a printed beam a belt or motor pushes may pass where it failed, or give a smaller `values.creep` or
`values.creepSag`; no design newly fails. No figure of the examples moves, and no printed size does.
