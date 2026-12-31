---
title: Sizing a frame with loads on its joints is fast again, and tries every mix of up to eight
bump: minor
---

### Changed

- **A frame with five to eight loads on its joints may be sized deeper, or a beam of it newly said not to hold printed.**
  `cad frame --size`, `frame.size` and `beam.printable` try every mix of the ways the loads can act up to 256 mixes a
  pose, in place of 16. They said before that mixes were left out (`refs.mixesLeftOut`); now they judge them. With nine
  or more they still say so.
- **`beam.printable` may newly say that a beam does not hold on buckling.** The frame with the beam printed was judged
  only in the case that squeezes that beam most. Another case can squeeze it less, or pull it, and buckle the frame far
  sooner. Every case is now judged for each beam that any of them squeezes: every pose, and every way that the loads on
  joints can act. The beam has the least margin, which is never higher than before. The finding gives the force along the
  beam in that case.
- **Trying beams printed takes longer with five or more loads on joints**, in `cad check` too, as every mix is now
  judged. For a box with 12 beams tried printed it takes about twice as long at six loads, and five to six times as long
  at eight (one to two minutes on the machine it was timed on). With four loads it takes a third of the time it did.

### Fixed

- Sizing a frame with several loads on its joints no longer takes longer for every mix it tries (#1126). Each load is
  solved once and the mixes are added up. A box with four such loads is sized ten to twenty times as fast as in
  the release before, with the same result.
- Of mixes that come to the same figure, the one `frame.size` names may differ.

No printed size moves.
