# Changelog: @rulecad/printcheck

What changed in each release, for someone upgrading a workspace. Releases before this file was started are described
in their pull requests on GitHub.

## 0.4.1: slivers a boolean leaves no longer turn a bridge into a ledge, or into a tip in mid-air

### Fixed

- A flat roof held along both long sides was called a ledge (`print.ledge`) or said to start in mid-air
  (`print.mid-air`) when a boolean had cut the top of one side's 45° slope into a sliver dipping less than half a layer
  under the roof, or left a sliver thinner than a hairline (0.01 mm) along the roof's edge, as it does where a screw's
  hole runs up through a nut slot's roof. Such a slope now holds the edge it meets, and an edge is matched to the wall
  under it within a hairline.
- A sliver triangle thinner than a hairline hanging from a face, which a boolean leaves where a cone breaks out of a
  face, was called a tip starting in mid-air (`print.island`). Slivers are now left out of that check.

For someone upgrading: no printed size moves. Some designs that warned of a ledge, mid-air underside or tip now pass.

## 0.4.0: an unused total removed; needs Node 22.13 or later, the version the kit is tested on; printcheck finds overhangs beside bridges, and ring-shaped ceilings round holes

### Changed

- A total of downward-facing area the check added up and never used is gone. No printed size moves, and nothing a
  design or a check does changes.

- @rulecad/printcheck now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package,
  and the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

### Fixed

- The sliced overhang no longer takes the area of every flat underside in the part off the whole part's overhang. It
  leaves out only the layer just over each flat underside that the bridge and ledge checks judge, there and nowhere
  else, so a part with bridged slots or pockets no longer hides a 60° overhang elsewhere (#382).
- A hole in a flat underside whose edge nothing holds, such as a counterbore opening on the bed, is now a ledge as
  wide as the ring round the hole. It passed as a bridge measured across the hole (an M3 or M5 seat passed; a
  14.4 mm seat over a 9.1 mm hole was called a 5.3 mm bridge). An underside that is a bridge taken whole, its hole
  filled in (a nut slot's roof with the screw's hole up through it), is still a bridge as wide as it is. So is a
  counterbore opening on the bed whose seat is no wider than the printer's bridge (a 4.8 mm seat at 5 mm): it passes
  as a bridge as wide as the seat.
- The faces of an underside are joined into one underside across a sliver face a hairline thin, which a boolean leaves
  and the check sets aside. A ring round a hole made with 64 sides was cut into pieces there, each measured as a
  ledge reaching further than the ring, or as a bridge.
- No overhang tick sits above a finding that says the part needs support. The two overhang checks say what they
  measure ("no sloped overhangs past 45°; flat undersides are checked on their own"), and when a ledge, a bridge too
  wide, an underside or island in mid-air is found, their tick becomes a note (`info`) that says so. The faces'
  tick also becomes a note when the sliced layers lie out past the limit (a staircase of treads each narrower than a
  line has no sloped face, but leans as a slope does).
- A hole or wall that ends exactly at a layer's middle (9.1 mm at 0.2 mm layers) is now in that layer: the slicing
  left it out, drew the layer with the hole filled in, and counted a false overhang there, which the old sum of flat
  undersides used to hide.
- When a part is sliced, the face-by-face figure ("… mm² of facets lean past 45°; sliced, the layers decide") is a
  note (`info`), not a pass.

Upgrading: parts with bridged slots or pockets and an overhang elsewhere, and plates with a counterbore or a stepped
hole opening on the bed, now warn where they passed (`print.overhang.sliced`, `print.ledge`). A pilot recess round a
shaft hole opening on the bed is now a ledge of the ring's width, not a bridge across the hole. `widest()` and
`ledges()` take the printer's bridge as a fourth argument (5 mm unless given). A program that reads `print.overhang`
or `print.overhang.sliced` at level `pass` should allow `info` too. No printed size moves.

## 0.3.3: gaps and bridges in a print-in-place part (#162)

### Changed

- `check` with many parts is far faster: whether a face rests on another part is found from the faces filed on a 2 mm
  grid across the bed, not from every face of every part. A gearbox printed in place (six parts, about 340,000 faces)
  went from over ten minutes to 44 s. Every finding is the same (#162).
