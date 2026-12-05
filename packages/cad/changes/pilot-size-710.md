---
title: A pilot's, a tapped hole's or a printed thread's size sets how strong its thread is
bump: patch
---

### Fixed

- `cad check` worked out the strength of a bought screw's thread in a printed pilot, a hole to tap or a thread drawn
  to print as if the hole left the screw the standard's full tooth to bite into, whatever size the hole was drawn. A
  pilot drawn too wide passed at full strength. It now hands the hole to @rulecad/fixings' `stripping` and `screwLoad`,
  which take the share of the standard's tooth the hole leaves: a wider hole leaves a shallower tooth, which strips
  sooner. The load the thread strips at, the most torque to tighten to (`fasten.seat`, `fasten.torque`, `cad order`)
  and the joint's margin under a load (`fasten.load`) all follow from it, and each finding names the hole's size.
- The size a pilot or a hole to tap prints to is the size drawn less the printer's `hole_comp` (a printed hole comes
  out that much small), and never less than the thread's basic minor diameter. The X1C's `hole_comp` is a community
  figure, so the size printed is an estimate, and `fasten.end` says so. A hole in a part that is not printed (a
  reference, a circuit board) is taken as drawn. A thread drawn to print is taken by its drawn tips, as fixings draws
  it for a printed bolt or for a bought screw.
- A bought screw into a thread drawn to print for a larger screw (an M8 screw in a printed M10 thread, whose tips stand
  clear of the screw's crests) passed `fasten.end` and was worked on the standard's full tooth. Its teeth hold nothing:
  `fasten.end` now fails, naming the thread to draw.

For someone upgrading: margins and torque limits on screws into pilots, tapped holes and printed threads fall. An M3
screw 5 mm into the kit's 2.9 mm pilot in PLA (2.8 mm as printed) is now worked out to strip at about 300 N where it was
about 830 N, so the most torque its thread takes falls from about 0.25 N m to 0.09 N m, which `fasten.seat` and `cad
order` now give as the torque to tighten to; a torque given above about 0.18 N m now fails `fasten.torque` (before, up
to 0.5 N m passed or warned). These are estimates on a cut thread's sum: a screw that forms its own thread pushes
plastic into the tooth, so it may hold more, until the M3 pilot coupon's strip torque is measured.
No printed size moves.
