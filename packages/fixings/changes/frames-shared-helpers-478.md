---
title: the small helpers fixings, frames and motors share come from one module, @rulecad/fixings/internal
bump: minor
---

### Added

- `@rulecad/fixings/internal`: the small helpers fixings shares with @rulecad/frames and @rulecad/motors (how a number
  or a value is said in a message, a finding and a rule in the kit's one shape, a step rounded up to, and the printer's
  and a material's rule sets from what a function was handed). It is for the kit's own packages and may change in any
  release: a design should not import it. Frames and motors take it from here instead of the twenty copies they each
  kept, some of which had drifted apart.

### Fixed

- A material named "constructor" (or another name every object has, such as "__proto__") is refused by name, "no
  material ... There are: ...", where it stopped with "Cannot read properties of undefined".

### Changed

- A value given as NaN or Infinity is said as itself in a message, where fixings said `null` (what JSON writes for
  it): `holeModel('M3', { depth: NaN })` now ends "(got NaN)". No other message changes: numbers are said to the three
  decimals they always were.
  **Upgrading:** nothing to do. No check's verdict and no printed size moves.
