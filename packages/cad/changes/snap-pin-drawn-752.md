---
title: A snap pin a design draws itself is held to the same strain limit as a named one
bump: patch
---

### Fixed

- A snap pin (a printed peg split down its middle, with a barb at its tip) was checked for the strain its two halves
  take as they close only when it was named as a fastener in a fit (`"pin": "snap pin 4x6"`). One a design drew
  itself with `v.flexures.snapPin(...)` or `v.fixings.snapPin(...)` got its solid and nothing else, so a pin that bends
  past what the plastic takes, and may snap as it is pushed home, passed `cad check` without a word. Each snap pin a
  design draws is now recorded with its build (as `v.fixings` records its holes), handed back by the sandbox with the
  parts, kept with the build, and checked by `cad check` against the project's plastic with the same finding as a
  named pin, `pin.strain` (`fixings.snap_pin_brief`, 3.2% in PLA): pass within it, fail past it, naming the barb
  (`lip`) and the slot that would pass. Pins drawn alike are said once, with their count. A snap pin 3x4 or 2.5x4 with
  the default 0.4 mm barb now fails, as it does when named.

For someone upgrading: `cad check` on an object that draws snap pins gains a `pin.strain` line for them, and fails
where a pin bends past the limit; put the barb or the slot the finding names into the design. Every kept build is
made again once after the upgrade. No printed size moves in your designs. In the kit's own examples, the gears
project's tensioner frame now draws its two 2.5 mm push pins with a 0.25 mm barb, not 0.3 mm (they bent 3.75%), and
the holds coupon's 4 mm snap pin with a 0.5 mm barb fails its check on purpose: it is printed to find out whether it
breaks (MEASURE.md row 40).
