---
title: castor feet build, and their plates and bolts are checked and listed
bump: minor
---
### Fixed

- A generated frame with `feet: 'castor'` stopped every build: the castor plate needs the castor's hole spacing and
  bolt thread, and the generator had nowhere to take them. `feet` now takes `{ kind: 'castor', holes: [x, y],
  thread: 'M6', top }` (`top`, the castor's top plate's thickness, is 3 mm where left out, an estimate), and each end
  item carries them in `with`. `'castor'` alone is refused by name, saying to give holes and thread. A profile with no
  bore in its end is refused before the build, as for the other printed feet.
- `castorPlateModel` checked bending with the short lever over the wide section, so a rectangular castor's plate read
  up to 8.5 times stronger than it is ([100, 40] M6 on 2020: 0.59 MPa, margin 66). It now checks each way with its own
  lever and section and takes the worse: 4.59 MPa, margin 8.5, and the plate is sized from that.
- A castor plate's screw into the end is placed at its head's seat, pointing into the beam, as a foot's is, so a
  fasten through its anchor `b1` seats it.

### Added

- `castorPlateModel` lists its four bolts as `hardware`, chosen to length through the plate and the castor's top
  plate into a nut, with their nuts and, where the bare seat on the plastic cannot take a bolt tightened fully and
  there is room for it beside the beam, a plain washer under each head; `torque` and the finding `fitting.seat` give the most to tighten them to.
- `END_DEFAULTS.top`: the castor's top plate taken as 3 mm (an estimate) where none is given.
- Every end part screwed into a beam's end (foot, levelling foot, castor plate, stacking foot) has a `fitting.torque`
  finding: the most torque to tighten its screw to, half what the plastic under its head takes (an M5 cap on PLA:
  0.62 N·m), as cad's fasten check gives it.

For someone upgrading: rectangular castor plates come out thicker (a [100, 40] plate on 2020 at 250 N, 10.6 to 11 mm),
and every castor plate is a little wider where its bolts take washers (a [60, 60] plate, 73.4 to 74 mm across). Where
a castor's holes leave room beside the beam for a bolt's head but not its washer, the head bears on the plate bare and
is given the lower torque its own seat takes (no washer listed). `feet: 'castor'`
alone is refused: give `{ kind: 'castor', holes, thread }`.
