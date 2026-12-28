---
title: PLA's snap pins, seats and threads follow the newest edition of its maker's sheet
bump: minor
---

### Changed

- **A joint in PLA near its limit may newly fail or be warned.** The `pla` set is 10% to 11% weaker (see the note of
  `@rulecad/rules`), so what a seat, a pilot's thread, a printed bolt or a pin takes in PLA falls by the same share. An
  M3 cap head on PLA is now tightened to 0.09 N m at most (it was 0.11), and an M3 screw in 5 mm of PLA pilot to
  0.08 N m (it was 0.09) (#1101).
- **A split snap pin in PLA may bend 3.12%, where it could 3.2%.** `fixings.snap_pin_brief` is 2.3 times the plastic's
  yield strain (it was 2.2). It is worked out from pins that were printed in PLA and held at 3.10%. PLA's yield strain is
  now 1.36%, so that is 2.28 times it. The kit's default pin, `snap pin 4x6`, bends 3.09% and still passes.
- For any other plastic the same rule now allows a little more: PETG 4.32%, where it was 4.13%. No PETG pin has been
  tried at either strain, and the finding still says the figure is an estimate.

### Printed sizes that moved

- The bead of an annular snap in PLA, where its strain limits it, stands out less: 0.274 mm where it was 0.294, or 0.138
  where it was 0.148, in the README's examples. Its limit in PLA is 0.57% (it was 0.61%).
- An annular snap in PLA sized for a holding force has a little more bead: 0.241 mm where it was 0.232, for 1,000 N.
- No hole, thread, pin, magnet pocket or nut trap moved.

Upgrading: check your PLA designs again once you have taken the new `pla` set (`npx cad rules update pla`). Tighten screws
to the new torque the finding gives. A snap pin that newly fails needs a barb a little shorter or a slot a little longer:
the finding names both. A snapped lid you print again may click more softly than the last one.
