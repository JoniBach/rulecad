---
title: frame.tip finds joints' loads that tip a frame in opposite senses
bump: minor
---

### Changed

- **A design can newly fail or be warned.** `cad check`'s `frame.tip` takes each load on a joint (one `"loads"` says, a
  belt's push, a motor's reaction) the way that tips the frame, as nothing says which way it acts. It took them in the
  sense each joint's axis is written in, so two that tip the frame only when they act in opposite senses passed. Loads
  given in `"loads"` are taken to last, so they fail a frame they tip; a belt's or a motor's push is warned of. Turning a
  joint's axis round no longer changes what `frame.tip` says.
- The reactions of one motor that turns several hinges are not added up: the largest is taken.
- The finding names the joints whose loads turn the frame (`refs.joints`), and `refs.case` is the pose, without the
  `, joint loads +` or `-` it had.
- The reference and the notes for agents say so, and no longer give the limit that such loads were not found.

### Fixed

- A failure of `frame.tip` gives the worst case over each edge of the feet, not the first.
- Where the loads pull a frame up with more than it weighs, `frame.tip` says by how much (`values.lift`), in place of
  "0 N in all". Where only a brief push does so, that is the warning, and the side push is read without it.

Upgrading: a frame standing free with loads on two or more joints may newly fail or be warned. Widen its base, carry the
weight lower, or bolt it down and say so with `"frame": { "supports" }`. No printed size moves.
