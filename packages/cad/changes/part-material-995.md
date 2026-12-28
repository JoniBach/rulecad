---
title: a part is judged and weighed in its own material
bump: minor
---

### Added

- `cad list` lists each plastic apart, with its own grams (`totals.materials` in `--json`), minutes and price, and a
  part of a metal under "Not printed" (`unprinted`): weighed at its own density and counted in the machine's grams,
  with no print time, no price and no place on a plate. `cad kit` names such a part under "Made another way".
- `object.material` warns of a part whose `"material"` is a name the kit cannot read. The part is judged as the
  project's plastic and weighed at 1.25 g/cm³, and the finding, the list and `mass.parts` say so. At info it says what
  a name was read as where that is not plain: `"PETG-CF"`, read as `petg`; `"plastic"`, which is the project's; and a
  metal, whose part is still drawn and checked as a print, its holes with the printer's hole compensation.

### Changed

- **A part that names its own `"material"` is judged and weighed in it, not in the project's plastic.** So a part
  that passed may now fail: a snap pin drawn in a PLA part of a PETG project is held to the 3.2% strain PLA takes, no
  longer to PETG's 4.13%. A part that names none is judged in the project's plastic, as before. The rule holds for
  what `v.fixings` draws in the part, its snap pins, the holes a fit's pins bear on, the thread a printed bolt goes in (by
  its load and by its torque), a motor's mount and its heat, a hub on a shaft, a joint's printed clips, how far a
  link bends, a gripper's leaves, every weight (so the loads on motors, joints, belts and frames), the minutes, the
  price and the plates.
- The name is read one way everywhere, whole and then word by word: `"PLA Tough"` is `pla` and `"aluminium 6061"` is
  `al6061`, and `"PA-CF"` is `pa_cf`.
- A metal named by its class alone (`aluminium`, `steel`) is weighed as al6061 or s275, and the output says so. No
  strength is taken for it, so a check that needs one says at info that the part is not judged, and asks for the alloy.
- An annular snap joint drawn in a metal part is refused (`fixings.kind`): it was sized for PLA.
- `motor.heat` says at info where the mount's plastic has no softening point in its rule set (TPU), so its heat is not
  checked.
- A printed beam is weighed and plated in the plastic it is judged in, where its item names none.
- The motor checks read the workspace's own copy of a material's rule set before the kit's.

### Fixed

- A build kept for one material is not used for another: the material a design's fixings are drawn for is part of what
  a kept build is known by. Changing a part's `"material"` also packs its plate again.

### Printed sizes that moved

- None in the kit's examples and templates. In a project whose plastic is not PLA, or a part that names another
  plastic, an annular snap joint drawn with `v.fixings` (`annularBead`, `annularGroove`) is now sized for that plastic,
  where it was sized for PLA: a 40 mm lid's bead stands off 0.391 mm in PETG, where it stood off 0.348 mm. Give the
  call `material: 'pla'` to keep the old size.
- A pilot or an insert's hole drawn with `v.fixings`, in a part that names a plastic of its own, now takes the printer's
  figure measured for that plastic, where the workspace has one (`x1c.pilot_m3_petg`). It took the figure for the
  project's. Give the call `material: 'pla'` to keep the old size.
