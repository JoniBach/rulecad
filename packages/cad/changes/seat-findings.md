---
title: object checks report every estimate, shaft seats included, and a reference's holes get no hole compensation
bump: minor
---
### Added

- `cad check` now reports each seat a design draws with `v.shapes` for a bought part (`shaftBore`, `bearingSeat`,
  `plainBearing`, `pulleyBore`) as it reports `v.fixings`'s holes: a `seat.drawn` finding saying what the seat was
  drawn to, the fit it rests on and how far that fit is trusted (its kind). A press-fit bore for a 5 mm shaft, drawn
  5.06 mm, rests on `SHAFT_FITS.press`, an estimate nobody has pressed a shaft into yet, and now says so. The findings
  are kept with the build, so a check that reuses a kept build says them too. `@rulecad/shapes` is unchanged.
- An object's own check now warns when it rests on estimates (`rules.estimate`), as an assembly's check always has:
  the rule-set entries it reads that are estimates, and the seats drawn to an estimated fit. Before, only an assembly
  that held the object said so, although `AGENTS.md` promises that the check flags an estimate. An assembly's warning
  names those seats too: a seat drawn to an estimated printer rule (a bearing pocket on `x1c.press`) is named as that
  rule, to settle with `cad measured`, and one drawn to `SHAFT_FITS.press` by giving the fit that works.

### Changed

- An object that is not printed (`"role": "reference"` or `"board"`: a bought circuit board, drilled by its maker) has
  its `v.fixings` holes drawn to the rule's figure as it stands, with no printer hole compensation: a reference
  board's M2.5 holes are now drawn 2.9 mm (`m2_5.clearance`), where they were 3.0 mm (with `x1c.hole_comp`). The
  fasten check holds a reference's holes to the clearance figure as drilled, as it does a board's.
- The cad README lists `estimate` and `derived` among the kinds a rule carries.

For someone upgrading: object checks may now show a new warning, `uses estimates, not measurements`, and seat
findings; neither fails a check. Each design is built afresh once after the upgrade (the build cache's format moved
on). No printed part's size moves: only a reference's holes, which are never printed, are drawn smaller.
