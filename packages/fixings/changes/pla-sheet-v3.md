---
title: PLA's seats, threads and snaps follow the newest edition of its maker's sheet
bump: minor
---

### Changed

- **A joint in PLA near its limit may newly fail or be warned.** The `pla` set is 10% to 11% weaker (see the note of
  `@rulecad/rules`), so what a seat, a pilot's thread, a printed bolt or a pin takes in PLA falls by the same share. An
  M3 cap head on PLA is now tightened to 0.09 N m at most (it was 0.11), and an M3 screw in 5 mm of PLA pilot to
  0.08 N m (it was 0.09) (#1101).
- **What a split snap pin may bend does not move.** In PLA it is still 3.2%, now a figure of its own,
  `fixings.snap_pin_pla`: the kit's printed pins held at 3.10%, and a new data sheet does not change what they did. It was
  2.2 times PLA's yield strain, which with the new sheet would have failed the kit's own default pin. A strength you measured
  yourself (`"kind": "measured"` in your own `pla` set) still lowers the limit where it gives less, and no longer raises
  it. Any other plastic is still held to `fixings.snap_pin_brief`, 2.2 times its yield strain. A PLA of another name, such as `pla-prusament`, goes
  by that rule too, as it did.

### Printed sizes that moved

- The bead of an annular snap in PLA, where its strain limits it, stands out less: 0.274 mm where it was 0.294, or 0.138
  where it was 0.148, in the README's examples. Its limit in PLA is 0.57% (it was 0.61%).
- An annular snap in PLA sized for a holding force has a little more bead: 0.241 mm where it was 0.232, for 1,000 N.
- No hole, thread, pin, magnet pocket or nut trap moved.

Upgrading: check your PLA designs again once you have taken the new `pla` set (`npx cad rules update pla`). Tighten screws
to the new torque the finding gives. A snapped lid you print again may click more softly than the last one.
