---
title: Guides, drives and bought fittings on a frame read the workspace's own copies of their rule sets
bump: patch
---

### Fixed

- A rods guide read its rods, its lead screw's nut, the screw's ball bearings, the coupler, the motor and the endstop's
  switch from the kit's own rule sets, never the workspace's copies in `rules/`; a linear bearing of the workspace's
  own (`"bearing": "lm10-mine"`) was refused; a rail of the workspace's own was not read either. So a figure you had
  measured into your copy (`cad measured`) was ignored by these checks and the kit's used. They now read
  `rules/<set>.json` first, as every other check does: cad hands @rulecad/frames the workspace's sets of every part a
  rail guide, a rods guide, its screw drive, its endstop or a bought fitting reads (rail, rod, linear bearing, nut,
  bearing, coupler, motor, switch), beside the profile, slot, slot nut, material, thread, fitting, joins and lead screw
  sets it handed before. A wheels guide and a belt drive still read their wheels, eccentrics, belts, pulleys, idlers and
  the belt's motor from the kit's sets: that is to be put right separately.
- A bought fitting of the workspace's own placed at a beam's address (`{ "bought": "my-end-cap", "at": "x1.a" }`)
  stopped `cad check` with "no bought fitting": it is now judged on the beam like the kit's.
- The findings that rest on one of those sets name it `(your own set)` where the figure is the workspace's copy's
  (`guide.travel`, `guide.rating`, `guide.drive`, `guide.coupler`, `guide.endstop`, `rods.span`, the printed parts'
  own findings and `fitting.fit`), and `guide.travel`'s and `guide.drive`'s `refs.own` list them. `guide.endstop` now
  names the switch's set beside its item.
- Upgrading: in a workspace whose `rules/` holds a set of one of those parts (a motor's set copied there by a design's
  `uses`, say), every build whose design uses frames (`v.frames`) is made again once, because the sets cad hands frames
  are part of each build's key (a release of such a design records those sets' files with it too). Where the workspace
  holds copies of these sets whose figures differ from the kit's, the guide's printed holders, carriage, motor plate and
  endstop mount are drawn from your figures, so their printed sizes move, and a check may now pass, warn or fail
  differently; where it holds none, nothing moves.
