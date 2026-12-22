---
title: printable(part, printer), with the material and model in the part; shapedBeamModel
bump: minor
---

### Changed

- `printable(part, printer)` is called as every library's `printable` is (#490): the material and the flexure's model
  it checks the travel and the stop by come in the part, `{ thickness, width, travel, stop, material, model }`. The
  kit's own calls (the generators' print findings, `compose`, the gripper, the strain report) now pass them so.
- `beamModel` is now `shapedBeamModel`: @rulecad/frames' `beamModel` is a frame's beam, cut from a profile, and means
  another thing. Its refusals name `shapedBeamModel`.

Upgrading: `printable(part, printer, material, model)` and `beamModel` still work for one more release and give the
same; move to `printable({ ...part, material, model }, printer)` and `shapedBeamModel`. No printed size moves.
