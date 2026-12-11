---
title: A stress-limited layout is judged at its surface, optimised again when it reads over, and says when it still does
bump: patch
---

### Fixed

- The lightest layout under a stress limit held the limit at its cells' centres, half a cell inside the part, and was
  reported as within it while its surface, where a bending part peaks and where cad check's `min_safety` reads, was
  over: the tests' cantilever at 40 MPa read 66.9 MPa at its surface. Now the limit is judged at the surface of the
  part as drawn, away from the cells beside a support or load (within 3 mm, where stress on a few cells reads higher
  the smaller the cells, as cad's analysis says it). A settled run that reads more than 2% over there is optimised
  again, up to twice, holding its centres to a lower limit, and the run that reads lowest at its surface is kept.
  `result.stress` gains `within` (whether it keeps to the limit), `held` (the centre limit of the kept run), `runs`
  and, in `drawn`, `at`, `beside`, `away` and `judged`; a part still over gets a warning with the figure, where and by
  how much. `steps` counts every run's.
- Upgrading: a stress-limited layout whose surface read over its limit may now come out heavier (the L-bracket on
  2 mm cells at 25 MPa: 43% of its space before, 69% after three runs, its surface from 30.8 to 24.8 MPa) and takes
  two or three times as long; one within its limit at the first run is unchanged. The cantilever at 40 MPa, over only
  beside its held edge, is unchanged.
