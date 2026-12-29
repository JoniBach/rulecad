---
title: Sizing a frame with loads on its joints is fast again, and tries every mix of up to eight
bump: minor
---

### Changed

- **A frame with five to eight loads on its joints may be sized deeper, or a beam of it newly said not to hold printed.**
  `cad frame --size`, `frame.size` and `beam.printable` try every mix of the ways the loads can act up to 256 mixes a
  pose, in place of 16. They said before that mixes were left out (`refs.mixesLeftOut`); now they judge them. With nine
  or more they still say so.
- **`beam.printable` may newly say that a beam does not hold on buckling.** A load that does not reach a beam squeezes it
  the same whichever way it acts, but it can still buckle the frame one way and not the other. The beam was judged in one
  of those ways, picked by rounding. It is now judged in each of them (squeezes within a thousandth of each other), and
  has the least margin. The margin is never higher than before.

### Fixed

- Sizing a frame with several loads on its joints no longer takes longer for every mix it tries (#1126). Each load is
  solved once and the mixes are added up. A box with four such loads is sized ten to twenty times as fast as in
  the release before, with the same result.
- Of mixes that come to the same figure, the one `frame.size` names may differ.

No printed size moves.
