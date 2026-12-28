---
title: The frame checks take each joint's load in its worst sense
bump: minor
---

### Changed

- **A design can newly fail or be warned.** `cad check` takes each load on a joint (one `"loads"` says, a belt's push, a
  motor's reaction) the way that makes each figure worst, as nothing says which way it acts: in `frame.deflection`,
  `frame.stress`, `frame.buckling`, `beam.creep`, and the load each foot is judged at (`fitting.margin`). It took them
  in the sense each joint's axis is written in, all one way and then all the other, so two loads written in opposite
  senses cancelled. Turning a joint's axis round no longer changes what these checks say.
- **One load on a joint is enough to newly fail `frame.buckling`.** The whole frame's factor took the loads only the way
  their axes are written.
- `cad frame --size` and `beam.printable` try each design under every mix of the loads on joints, up to 16 mixes a pose
  (four loads), so they may choose a deeper profile, or say that a beam cannot be printed. With more loads than that
  they still solve them all one way and all the other. Both then say so (`refs.mixesLeftOut`), and `beam.printable`
  is for information, never a pass.
- Sizing a frame with several loads on its joints takes longer: three to six times as long with four.
- The reactions of one motor that turns several hinges are not added up: the largest is taken.
- The findings name the joints whose loads make the figure worst (`refs.joints`), and `refs.pose` is the pose, without
  the `, joint loads +` or `-` it had. The reference and the notes for agents say so.

Upgrading: a frame with loads on its joints may newly fail or be warned. Take a deeper profile, a shorter span or a
brace, or a foot that carries more. A frame with no load on a joint keeps every figure. No printed size moves.
