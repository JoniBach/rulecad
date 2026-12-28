# Enclosures: cases, their boards and their openings

Notes for AI agents on cases and boxes (a part that holds a board or a device, with openings for what plugs in),
from `npx cad agents enclosures`. They add to AGENTS.md. EXAMPLES chapter 6 draws a board and a case that reads it,
with the board screwed in; the workspace's own lidded box (`home/lidded-box`) is a box with its lid screwed on. The
board itself is in the boards note (`npx cad agents boards`).

## A case built round its board
- A part built round another reads it, never copies its numbers: `"uses": ["home/pad"]` in the case's .json, then
  `pad.board_w` in an expression and `v.pad.board_w`, `v.pad.board_d`, `v.pad.board_x`, `v.pad.board_y`,
  `v.pad.thickness` and `v.pad.board_holes` (each `{ x, y }`) in its code. A board that changes moves its case with
  it. `"uses": ["home/pad@^0.2.0"]` also holds it to a version.
- The board stands on bosses, one under each of its holes, each with a heat-set insert's hole in its top:
  `v.fixings.insertBoss('M2', { height, outer, at })` gives `{ boss, hole }`, the hole, its depth and the least wall
  from the insert's rules. Make each boss as tall as the room the board needs under it, and wide enough to join the
  wall beside it.
- **The board is screwed in by a `fasten`**, through its own mounting holes:
  `{ "screw": "M2 cap", "through": ["pad"], "into": "case", "holes": "pad.board" }`, with a fit that says the board
  stands on the bosses (`{ "a": "pad", "b": "case", "min": 0, "max": 0.05 }`). The check finds the board's holes,
  follows each screw into its boss and chooses the length; report what it says (`fasten.*`) and the screws `cad list`
  counts.

## Openings
- A port, a switch's cap, a light pipe: cut each with `v.shapes.wallOpening({ width, height, depth, at, into, bridge })`,
  which prints without supports as drawn: wider than the printer's `bridge`, its roof rises at 45° each side to a
  flat that wide. `at` is the **centre** of the opening's square part on the face it enters by, never its bottom
  edge: put it on the centre of what passes through (a plug's), or the opening sits half its height low. Size it from
  what passes through and the printer's fit each side (`c.overmould_width + 2 * v.x1c.fit`), never a typed number.
- **Check every opening by fitting what passes through it**: a port's plug, a switch's cap, a cable. For a cable,
  draw its plug as a `reference` object with `v.shapes.plug(v['usb-c'], { at, into, length })` (sets `usb-c`, `usb-a`,
  `micro-usb`, `barrel-jack-5-5`; `at` the socket's mouth, `length` reaching out past the wall's outside face) and fit
  it against the case with `min` the printer's fit. The plug's `overmould_length` is an estimate, so the check warns
  until the person measures their cable or `length` is given: say so. The kit's example (examples/bench, project
  enclosures, `usb-box-plug`) fails a port placed on its bottom edge.
- A lid is its own part: screwed on with a `fasten` (as the lidded box), clipped or pressed on with a fit that says
  `"fastens": true` and names what holds it (`"fastener"`: the assemblies note, `npx cad agents assemblies`). Check
  the views from below and `cad preview --explode` for what goes in from inside.
