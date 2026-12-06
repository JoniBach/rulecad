---
title: Guide margins refuse a load that is no load, and rail and rod guides give a rated life
bump: minor
---

### Fixed

- `rodMargin` passed a load that was no load: a NaN (a mass left out, times g), a string or an empty list gave a margin
  of Infinity and `'pass'`, and no load at all threw a TypeError. It now refuses such a load by name, as
  `carriageMargin` and `wheelMargin` do, and it refuses a model that is not a rod carriage's. All three share one
  guard, and each now refuses a rating missing or zero (its load over it came out as no number) instead of passing it.
- `rodMargin` read its bearing from the kit's sets only. It now reads the set the model was made from, else the sets
  given (`{ given: { sets } }`), else the kit's, and refuses an unknown one by name. `rodsLayout` and
  `rodCarriageModel` now read a bearing from `given.sets` too.

### Added

- `carriageMargin` and `rodMargin` give `life_km`, the guide's rated life in km of travel: (C / (fw × P))³ × 50 km, C
  its dynamic rating, P the load it carries (a rail carriage's summed load as C0 × sum; a rod carriage's most loaded
  bearing) and fw the load factor, 1.5 unless `factor` is given (`GUIDE_DEFAULTS.life` and `GUIDE_DEFAULTS.factor`,
  estimates from HIWIN's catalogue). Each also gives `findings` with a `guide.life` finding: an info, or, with `duty`
  (the travel it must last, km), a warning under it and a pass over it. `wheelMargin` gives no life: a wheel's set has
  no dynamic rating.

Upgrading: a call that passed a NaN, string or empty load to `rodMargin` now throws: find where the load came from.
Both functions take a third, optional argument (`{ duty, factor }`, and `given` for `rodMargin`); the margins and
levels they gave before are unchanged. No printed size moves.
