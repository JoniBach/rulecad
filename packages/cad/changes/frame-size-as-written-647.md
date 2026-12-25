---
title: frame sizing's figures are those of the frame as written
bump: minor
---

### Added

- `cad frame --size` prints the sags nearest their limits, and names each profile of the list it turned down for its
  joins, with why, whether or not a design meets every limit; so does the `frame.size` finding. With `--json`: `sags`,
  `turnedDown`, and `asWritten` where a beam would change.

### Fixed

- The masses, margins and sags `cad frame --size` prints are those `cad check` gives once the profiles are written in
  (issue #647). It tried profiles on the lines as drawn and printed those figures, a few per cent out where a beam
  between thinner or deeper posts is written longer or shorter: a box drawn in 3030 and sized to 2020 sagged 0.0517 mm
  as written, where its sizing came to 0.0484 mm. Where a margin differs from the one tried by over 1 %, it says both.
- Sizing no longer chooses a blind join whose button head is too tall for the room under the slot's lips, which
  `--write` then refused.
- The hint to use `--write` appears only where it would change a beam.

Upgrading: sizing passes over some profiles it chose before (an M6 button head, 3.3 mm high, does not fit MISUMI's 2020
slot), so where a list holds nothing else that fits, `frame.size` now fails, naming the join. `--write` writes nothing
where the frame as written breaks a limit of `frame.size` that it met as tried. No design changes until you write one,
and no printed size moves.
