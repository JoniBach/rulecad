---
title: The search for the load case that buckles a frame soonest says which cases only hold the frame up by their loads
bump: minor
---

### Added

- `frame(model).combine(parts).soonest(sums)` gives `resting`: the places of the sums whose loads alone hold the frame
  one way, as it hangs from its pins. The true factor of each may be lower than is found, whichever sum comes out
  soonest. `rests` names such freedoms for that one sum only.

No printed size moves.
