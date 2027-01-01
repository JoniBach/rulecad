---
title: A beam that keeps the others upright is no longer said to be printable where the frame would buckle
bump: minor
---

### Changed

- **`beam.printable` may newly say that a beam does not hold printed.** It passed some beams with which, printed, the
  frame buckles. Look again at frames whose beams it passed:
  - A beam that no load squeezes was not judged on buckling at all. Such a beam can be what keeps the posts from
    swaying, and a printed one is far softer. The whole frame's buckling is now judged for every beam.
  - A frame that tips over could still have a beam passed. Its factor is now 0, and none is.
  - Where the frame as drawn has less than twice its load to spare, a beam was held to 2% under the frame as drawn, and
    could pass. It is now held to twice, as every beam is. The finding says that the frame as drawn falls short, and to
    mend that first.
  - Where only its loads hold a frame one way, as it hangs from its pins, the factor given is the most it can be. No beam
    is passed on it (`refs.notShown`). The beam's finding and the frame's say where to hold the frame.
- Where the frame's buckling cannot be solved the finding says why, and the beam is not passed. It was judged as a post
  free to sway instead, whatever the reason was.
- Of the beams that hold alone and not together, where the frame's buckling decides, the one that weakens the frame most
  goes back to its own material first. It was the first in the list.

No printed size moves.
