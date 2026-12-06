---
title: cad check's analysis says when its peak stress is beside a support or load, and passes on fea's warning about thin members
bump: patch
---

### Fixed

- The analysis's peak stress (`fea.strength`) often landed in the cells beside a support or load held at a few
  points, where stress rises without limit as the cells shrink: a PLA cantilever held at three points reads 27 MPa
  there on 2 mm cells, where beam theory gives 15. Nothing said so. Now, when the peak is within 3 mm (and never
  under two cells) of a node a support holds or the case's load pushes, the finding says it is beside a support or
  the load, and gives the peak away from every support and load (`values.beside`, `values.away`: its stress and
  where). The peak beside the hold is still the one judged against `min_safety`, and the text says so. The report
  in `.preview/` says the same in its table.
- `@rulecad/fea`'s warning that a peak is in a member too few cells thick to read stress closely
  (`fea.coarse-stress`) was dropped. `cad check` now passes it on, with the problem and load case named, and where
  it is in the problem's frame.

For someone upgrading: no figure that is judged changes, and no printed size moves. An analysis whose peak sits
beside a support or load has a longer `fea.strength` text and two new values; an analysis on cells too coarse for
its thinnest stressed member gains a `fea.coarse-stress` warning, so `cad check` on it now warns where it passed. In
`examples/bench`, `lever-plate` gains two (its peak member is 4 cells through) and `bracket-web` one (7 cells), and
the peaks of `lever-bar`, `lever` and `bracket-web` are said to be beside a support.
