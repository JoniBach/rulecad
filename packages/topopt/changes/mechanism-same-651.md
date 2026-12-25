---
title: a robust mechanism's worst copy moves the same within a tenth
bump: minor
---

### Fixed

- A mechanism optimised with `robust: true`: the copy that moves least (the design as made, made a little thin or made
  a little thick, which is what the run improves) now moves the same, within a tenth, for a hair's difference in the
  volume or in a machine's sums, where it has been measured: on Linux and Windows, not yet on macOS. The README's PLA
  inverter's moved 1.44, 1.49 or 1.72 mm at volumes of 0.29999, 0.3 and 0.300001; it now moves 1.70, 1.74 and 1.74 mm,
  and 1.64 to 1.75 mm at each of 121 volumes from 0.29994 to 0.30006, on Linux; on Windows, 1.72 to 1.75 mm at the
  five runs the tests make (#651).
- A robust mechanism's run no longer ends part way up the climb that follows its last sharpening. It ended when the
  travel of the copy that moves least matched what it was 10 steps before, whatever it did between: on Linux the
  inverter at a volume of 0.300011 stopped so with its thin copy at 1.57 mm, and on Windows, solved by multigrid, it
  ended with its thin copy at 1.55 mm where its other runs gave 1.73 to 1.75 mm. The travel must now hold within 0.1%
  at every one of those 10 steps (#651).
- Without `robust` a hair's difference matters less than it did, but still matters: the same inverter moves 0.94 to
  1.80 mm, where it moved 0.12 to 0.70 mm. That run improves only the copy made a little thin, so nothing in it holds
  the travel as made. Use `robust: true` for a mechanism you mean to make (#651).

### Changed

- A mechanism takes steps half as long as before: `optimise`'s `move` is 0.1 for a mechanism and its `tol` 0.005, where
  neither is given (0.2 and 0.01 for every other problem, as before). `optimise(spec, { move: 0.2, tol: 0.01 })` gives
  the steps as they were: without `robust` the run is then as it was before, and with `robust` it still ends by the
  new rule above.
- A robust mechanism's run takes a few more steps (the README's inverter 238 to 298 over those 121 volumes, where it
  took 226 to 290). The default for a flat part is 300 steps, which the longest of those only just fits: give a robust
  mechanism `steps: 400`, as the README's runs have. A run whose steps ran out says so (`converged` false, and
  `cad optimise` prints "stopped before it settled (raise steps)"), and may have stopped part way up the same climb.
- A robust mechanism optimised under a stress or strain limit, whose travel does not hold still, now runs to its last
  step and says it did not settle (`converged` false) where it used to stop on a chance match and say it had: the
  README's, 400 steps where it took 369. More steps do not settle it (1,200 did not), so for this one `cad optimise`'s
  "raise steps" is no help: read its travel and its peak stress as one run's figures, as the README says.
- Not settled, and said in the README: a robust mechanism's travel as made (`result.mechanism.travel`). Most often it is
  the same as its worst copy's (1.69 to 1.76 mm at 114 of the 121 volumes), but at 7 of them the run ended in another
  layout, whose copy as made moves 2.68 to 3.05 mm while its thin and thick copies move as far as the others' do. Plan
  on the copy that moves least: the least of `travel`, `copies.eroded` and `copies.dilated`.
- The README records every setting tried, and what is still sensitive and why: a mechanism without `robust`, a robust
  mechanism's travel as made, and a robust mechanism optimised under a stress or strain limit.

### Printed sizes that moved

- Every mechanism topopt optimises comes out as another layout, so a part drawn from one changes shape when it is next
  optimised, and its travel and peak stress with it: the inverter above, without `robust`, moves further and peaks at
  17.9 MPa under 10 N in place of 5.0. Check its stress and travel before printing it again. Parts that are not
  mechanisms (the stiffest for a volume, the lightest under a stress limit) are as they were.

Upgrading: nothing to change. `cad optimise` works a mechanism out again, as its kept result came from the older solver.
