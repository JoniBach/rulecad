---
title: the method of moving asymptotes written afresh from Svanberg's papers, so all of topopt is MIT
bump: minor
---

### Changed

- `mma`, the step the stress-limited, mechanism and vent optimisations take, is written afresh from Svanberg's
  published papers (his 1987 paper and his 2007 notes "MMA and GCMMA, two methods for nonlinear optimization"), in
  place of the code that followed his GPL-licensed MATLAB `mmasub.m` and `subsolv.m`. Its subproblem is now solved by
  the dual method of the 1987 paper, to the same answer the notes' own solver comes to. The whole package is now under
  the MIT licence: THIRD-PARTY.md, the note on the old code, is gone, and the README's Licence section says so.
  Versions 0.2.2 to 0.3.9 carried the old code: if you copied `mma` from one of those, take it again from this one.
- `mma`'s signature and its step are as they were.
- Stress-limited, mechanism and vent results differ, since each step comes out a little differently (by about 10⁻⁵
  of a cell's density) and the differences grow over hundreds of steps. Measured on topopt's own tests, before and
  after: the lightest cantilever under 40 MPa uses 50.7% of its space (51.5% before), under 20 MPa 77.3% (76.1%),
  robust under 20 MPa 91.1% (89.1%), each keeping its limit; the force inverter moves 1.65 (1.58); the PLA inverter
  1.87 mm (1.81), made a little thin 16.7 mm (0.92), made a little thick 0.017 mm (0.023), its peak at 10 N 7.7 MPa
  (12.1); robust, 2.56 mm (2.99) with its worst copy 1.50 mm (0.92); robust under a 0.15% strain limit it ends well
  under the limit (0.28 MPa against 4.03) but hardly moving, 0.008 mm (1.90). The vented twist is the same to seven
  figures. The README's L-bracket, lightest under 25 MPa, uses 37.5% of its space (39.4%), compliance 433 N·mm (426), peak 26.2 MPa on its cells (the same) and 37.8 MPa as made (36.6); its picture is redrawn. The mechanism figures are that sensitive with the old code too: given a volume of 0.300001 in
  place of 0.3, the old code moved the PLA inverter's output 0.30 mm, not 1.81, and its robust run under the strain
  limit 0.66 mm; the new code, at 0.300001 and 0.29999, 0.77 and 0.56 mm. The README's tables now give the new
  figures and say so. Stiffest-layout results (a volume, no stress limit, no mechanism, voids allowed or refused) do
  not change at all: they never used `mma`. The kit's examples and templates optimise only stiffest layouts, so no
  printed size of theirs moves.
- A stress-limited optimisation runs several times faster: the step's subproblem is cheaper to solve.
- Every optimisation's cached result is worked out again once, since cad's cache key includes topopt's code.
