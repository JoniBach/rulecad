---
title: a breakaway support is not a loose piece, and holes are told from cracks by the printer's line
bump: patch
---

### Fixed

- A built-in breakaway support (a pad one support gap under a flat underside) is no longer called a loose piece. The
  same report used to pass the support and warn that a piece was 'loose from the main one', which nobody could clear.
  The `print.pieces` pass now says how many such supports there are, in its words and as `supports` in its values. A
  piece that is no support still warns, and so does one nearer than half a support gap to the part over it (a joint
  drawn a hair short).
- A gap in a flat underside is a hole, or a crack the slicer closes over, by the printer's own `line`; it was held
  against 0.42 mm whatever the printer's line. A printer that gives no `line` is still taken to lay 0.42 mm.

Upgrading: nothing to change. A part with a breakaway support in its mesh loses a `print.pieces` warning. On a printer
whose line is not 0.42 mm, an underside with a gap in it nearly as narrow as a line may now read as a bridge where it
read as a ledge, or the other way round. No printed size moves.
