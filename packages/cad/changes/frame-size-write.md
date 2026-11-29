---
title: cad frame --size --write checks the design it would write, and writes nothing that fails
bump: patch
---

### Fixed

- Frame sizing no longer chooses a profile whose blind joins cannot be tightened. A blind join's hex key comes in
  through the access hole across the beam it meets, and the sizing now holds it to reach the head, as
  `fasten.access` does. In OpenBeam's 1515 the slot's floor slants down to a narrow groove past the access hole, so a
  2 mm key cannot reach an M3 button head there; MakerBeam's 1010 stops it the same way. So an M3 blind join into
  either is no longer chosen. The frames guide's box was sized to 1515 everywhere and then failed
  `fasten.access` and `assembly.order`; it now stays in 2020, each group set by a join.
- A printed foot written in by `--size --write` takes the new profile's screw and tapped end. Before, a box drawn in
  2020 and written in 1515 kept its feet's M5 cap screws and M5 taps in the 1515's M3 bore, and `cad check` failed
  `fasten.clearance` and `overlap` at every foot.
- `--size --write` now checks the design it would write, as `cad check` does, before writing it. Where any check
  would fail, it writes nothing and names the failing checks, the first of them in full (`--dry-run` says the same).
  Where every beam already has the profile chosen for it, it writes nothing and says so, so a generated frame stays
  generated.

Upgrading: `cad frame --size --write` refuses some writes it made before, each a design `cad check` would have failed.
`cad frame --size` may choose a heavier profile than before where a lighter one's blind joins cannot be tightened. No
printed size moves.
