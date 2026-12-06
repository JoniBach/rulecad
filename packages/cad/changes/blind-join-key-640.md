---
title: A screw's key is never passed as reaching its head before a part the screw itself joins goes on
bump: patch
---

### Fixed

- fasten.access no longer passes a screw as "the key reaches the head before z2 goes on over it" where z2 is one of the
  parts the screw joins: that part is in place before the screw is done up, so it can never go on later. Such a block
  is now a fail at every screw it stands over ("… and it is one of the parts the screw joins …"), or the ball-end key
  warning where a tilted key clears it. Before, the build-order check named only the first screw it could not reach,
  and fasten.access passed the rest; a frame of OpenBeam (1515) joined blind by hand, whose slanted slot floor keeps
  the 2 mm key off every head, passed fifteen of its sixteen joins. If your design has such a join, cad check now fails
  it where it passed: move the screw or open a way through the part to the head (for OpenBeam, join with a bracket).
  Where the build-order check stops at another screw it cannot reach (so it gives no steps), a part over a head that
  the screw does not join is now said as information, "whether it goes on after the screw is done up is not known",
  in place of a pass that the key reaches the head before it goes on; put right what assembly.order says, and the pass
  comes back. No printed size moves.
