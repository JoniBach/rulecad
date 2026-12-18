---
title: A board part with rectangular or oval plated pads gets a real place, never NaN
bump: patch
---

### Fixed

- A part drawn with a plated hole in a rectangular or oval pad (`rect: { w, h }`) and no round `outer` size had its
  middle and size worked out as not-a-number. The KiCad board then said `(at NaN NaN 0)` for the part and all its
  pads, so KiCad could not open it, and the placement file (pick-and-place) gave the part no position. Such a pad is
  now measured by its rectangle as it is drawn (turned with the pad and with the part), so the part gets a real place.
  A pad that gives `outer` is measured by `outer`, as before.
- A plated pad with neither `outer` nor `rect`, or with an `outer` or a `rect` side that is not a size, is now refused,
  naming the part and the pad, instead of letting NaN into the files. So is a castellated pad (a half hole on the
  board's edge) with a `rect` and no `outer`: tracks join it part-way across its round copper, and without `outer`
  that join had no place.

Upgrading: nothing printed or made moves, and a board whose plated pads all give `outer` comes out exactly as before
(the thin module and the macropad are byte for byte the same). A design that gave a plated pad no copper size, which
used to export NaN, now stops with a message saying which pad to size. Where a pad gives both and its rectangle is
larger than `outer`, the part's box is still measured by `outer`, a little small; measuring the rectangle there would
move the thin module's routed copper, so it waits for the module's next re-route.
