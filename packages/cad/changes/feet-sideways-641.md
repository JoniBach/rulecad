---
title: Every foot under a frame is judged at the load the frame puts on it, its side push included
bump: minor
---

### Fixed

- A printed foot under a frame was judged at the frame's largest downward reaction over its load cases alone: the
  side push `frame.rack` racks the frame with at its top (the push `frame.tip` tips it with) leans more of the weight
  onto the feet on the far side, and was left out. Each foot's `fitting.margin` is now the largest over the load cases,
  each alone and with that push each way, and names the case and the push that governs (`refs.case`, `refs.push`).
  A box carrying 80 kg and racked by 200 N used to judge its feet at 201 N; each is now judged at 326 N.
- A foot placed by a point (`"at": [x, y, z]`) rather than a beam end's address was matched to no support: the frame
  was solved on its lowest ends, and the foot was judged at the 250 N default. It now stands on the beam end nearest
  it within 50 mm (`frame.reach`), as a support, and is judged at the reaction there (`refs.matched`, how far off).
  Farther from every end, it says it holds nothing up and how far off the nearest support is.
- A foot's built values (`load`, `margin`) now follow the load it is judged at, not the load it was drawn for.

### Added

- A bought levelling foot (`"bought": "fitting-motedis-foot-m6-d19"`) is judged at the frame's reaction too: its
  `fitting.margin` holds the reaction against the load its rule set allows (`allowable_load`), and fails over it. A
  set that gives no allowable load, as the kit's Motedis foot does not, warns that the foot is not judged. A bought
  item is taken for a foot the frame stands on by what its set says it is (`fitting_kind`), not only by "foot" or
  "castor" in the set's name, so a workspace's own levelling-foot set under any name holds the frame up and is judged.
- `frame.size` and `cad frame --size` say that the sizing does not weigh the frame's feet: `cad check` judges them once
  the profiles are written in.

For someone upgrading: a frame on feet now judges each foot at a larger load wherever it is racked, so a foot whose
margin was close may now warn or fail; a frame on the kit's bought levelling feet now warns that they are not judged
(add the maker's `allowable_load` to your copy of the set, with its source, to have them judged). A foot placed by a
point near a beam's end now holds the frame up there, so the frame's other figures may move a little. No printed size
moves.
