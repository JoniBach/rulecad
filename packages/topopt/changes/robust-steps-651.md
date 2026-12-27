---
title: a robust mechanism is given 700 steps
bump: minor
---

### Changed

- A mechanism optimised with `robust: true` is given 700 steps where `steps` is not given, flat or solid, with a stress
  or strain limit or without. It was given 300 (a solid 500), and since 0.10.0 a robust run ends only once the travel of
  its copy that moves least has held still, which takes most of that or more: the README's inverter took 238 to 298
  steps at 121 volumes a hair apart with Node 22, and 241 to 303 with Node 24, so three of those ran out of 300 steps.
  On macOS one of the tests' runs took 304. Nothing else changes: a mechanism without `robust` and the stiffest part are
  given 300 (500 for a solid) and the lightest layout under a stress limit 1000, as before, and `steps` given is kept
  (#651).
- Why 700, as measured on Linux with Node 24, each run allowed 2,000 steps: the README's and the tests' robust
  mechanisms took 246 to 295 steps to settle; `reference/inverter.mjs`'s inverter with `robust` added, 342; and of 47
  others like them (other volumes, springs, filters, cells, block sizes and outputs, a solid slab) 19 took more than
  300, the slowest but one 520 and one 960. 700 is twice the 342 and a third above the 520; the same inverter's count
  varies by a quarter for a hair's difference in volume, so less room than that would not hold. The one run of 960 does
  not fit: give such a run its own `steps`. On macOS and Windows only the tests' runs have been counted, in CI. Five
  took 264 to 304 steps on macOS and 262 to 283 on Windows. A sixth, at a volume of 0.2, took 311 on macOS, 329 and 374
  on Linux (Node 22 and 24), and 500 on Windows: a run that takes over about 440 steps on one machine may run out of 700
  on another.
- A wide filter on coarse cells can take more, or never settle. Of 56 more runs of the README's two inverters, with
  filters of 2 to 4 mm on 1 mm cells, 40 settled within 700 steps, 4 at 734 to 960, and 12 had not settled at 2,000.
- What it costs. A run stops when it settles, so one that settles takes no longer: the README's robust inverter takes
  its 246 steps, about 5 seconds, and comes out the same to the last digit given 300, 700 or 2,000. A run that never
  settles uses every step, so it takes 700 where it took 300. A robust mechanism under a stress or strain limit most
  often does not settle (of nine tried, three settled within 300 steps, one took 443 and five had not settled at 1,000),
  and the README's took 18 seconds where it took 7. Some with a filter of two cells or more do not settle either, with
  no limit, and also take more than twice as long. A solid that never settles takes 700 steps where it took 500, and
  solids are slow. To have a run as it was, give it `steps: 300` (`steps: 500` for a solid).
- The README no longer says to give a robust mechanism `steps: 400`. Its own runs still do, so its figures are as they
  were; it gains a table of those steps, what the copy that moves least gave on macOS (1.74 to 1.75 mm), and what its
  inverter under a strain limit gives with no steps asked for.

### Printed sizes that moved

- None in this repository: no example, picture or shipped result is a robust mechanism, and the README's and the tests'
  robust runs give their own `steps`, all but the new test's.
- A robust mechanism of your own that gives no `steps` comes out as another layout when it is next optimised, if its run
  used to run out of steps (`converged` false at 300 steps, or at 500 for a solid): it now goes on until it settles, or
  to 700. A part drawn from it changes shape, and its travel and peak stress with it. Most often that is a robust
  mechanism under a stress or strain limit, or one with a filter of two cells or more.
- The new layout can be the worse one, as a run that never settles is not better for more steps. The README's inverter
  under a strain limit of 0.15% (4.02 MPa) peaked at 3.29 MPa as made and moved 0.88 mm at 300 steps, inside its limit.
  At 700 it peaks at 4.13 MPa, 3% over its limit, and moves 0.26 mm. With no limit, the README's force inverter with a 2
  mm filter at a volume of 0.35 had a worst copy that moved 1.51 mm at 300 steps, and 1.18 mm at 700 (all on Linux, Node
  24). Where `converged` is false, check the stress and the travel before printing the part again.
- A run that settled within its steps comes out the same to the last digit, and so does every part that is not a robust
  mechanism.

Upgrading: nothing to change. `cad optimise` works each optimisation out once more, as after any change to the
solver's code.
