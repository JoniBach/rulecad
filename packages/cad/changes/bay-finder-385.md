---
title: One bay finder squares a corner-post box's rings; every beam's own sag is checked; the guide budget quotes the solved sag
bump: patch
---
### Fixed

- `cad order`, the build page, `cad kit` and `frame.square` found a bay only where its four beams joined each other, so
  on a corner-post box (the generated `box`, whose rails meet the posts, never each other) they squared the four
  upright sides and never the top and bottom rings: a box built to the page could lean in plan. One finder
  (`lib/bays.mjs`) now serves `cad check`'s solve, `frame.rack`, `frame.square`, `cad order` and the build page, and it
  follows joins through a post. A ring is never a side built flat (its rails do not meet); it is squared with the rest
  once every join is made, its diagonals set by its four rails' cuts.
- `frame.deflection` held a beam's sag only at a load, a named point or a guide, so a long rail carrying nothing but
  itself was never held to its span: a 3 m rail of 2020 held at its ends sags about 9.96 mm, against 8.33 mm, with no
  finding. Every beam's worst sag along its length is now held to its span over 360 (or the
  assembly's `frame.limit`): each beam over it fails, and where none is, the beam nearest its limit is said as the one
  pass. The sag is the beam's own bending, measured from the line through where it is held (its supports, and its
  joins to beams that reach a support without passing through it), so a short beam hanging from a long rail is not
  failed for the rail's sag; a beam held at one end keeps its tip's whole drop, whatever hangs from it. `cad frame --size` holds every beam to the same (with `@rulecad/fea`'s new `held`).
- The sag picture (`<assembly>.frame-sag.svg`, `cad beams`) read its 'at most' figure from the frame's nodes, the beams'
  ends and joins, so it said 0.039 mm for a frame whose rails sag 5 mm in their middles. It now reads every element's
  stations, the worst along any beam.
- `guide.budget` gave the beam's sag under a rail as the rail's own estimate (0.003 mm on the frames guide's box) while
  `frame.deflection` in the same report gave 0.0494 mm. It is now said after the frame is solved and quotes the
  frame's own figure; the estimate only where the frame is not solved.

For someone upgrading: `cad order` on a corner-post box lists two more bays to square in its last squaring step (the
count of steps does not change); `cad check` gives a `frame.deflection` line for every frame, and fails a long rail
that sags past its span over 360 on its own weight; `frame.square` gives two more bays, with their own
`cad measured ... frame.square.<beams>` names; the sag picture's figure grows. No printed size moves.
