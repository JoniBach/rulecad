---
title: PLA's printed fittings are sized on the newest edition of its maker's sheet
bump: minor
---

### Changed

- **A printed fitting in PLA near its limit may newly fail or be warned.** The `pla` set is 10% to 11% weaker and 4% to
  5% softer (see the note of `@rulecad/rules`), so a fitting's margin falls by as much. In PLA, the levelling foot under
  987 N holds 1.4 times where it held 1.56, a printed bracket on 2020 holds 2.7 times its 100 N where it held 3.1, and the
  torque each screw is tightened to on plastic falls with it (0.45 to 0.4 N m under an M5 cap head) (#1101).

### Printed sizes that moved

Where a fitting's size is worked out from its load, a PLA one comes out thicker:

- A castor plate on 2020 with M6 holes 100 by 40 mm apart: 11.4 mm thick (it was 11).
- An MGN12 rail jig on 2020: 41 mm long (it was 37).
- A bracket on 2020 sized for 300 N: 14.4 mm thick (it was 10.4). The default bracket, for 100 N, stays as it was.
- A hinge sized for 1,300 N, and a splice lap for a solid bar (56.8 mm, it was 56.4), grow a little.

Fittings in PETG, and those whose size comes from a screw, a nut or the slot, stay as they were.

Upgrading: check your frames again once you have taken the new `pla` set (`npx cad rules update pla`). If a fitting's
size moved and you already have it printed, compare the two before you print more: a matched set wants one size. If a
fitting newly fails, give it a lighter load, more screws where it takes them, or PETG.
