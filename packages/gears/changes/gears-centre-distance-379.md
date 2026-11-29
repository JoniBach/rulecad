---
title: mesh and contact judge a pair at the centre distance given, with its tips and its ring
bump: minor
---

### Already published

- The gear-mesh changes listed here (`mesh()` and `contact()` judging a pair at the centre given, and
  `mesh.tipClearance`) are already in @rulecad/gears 0.3.5 as it went out on npm on 2026-11-29, though that version's
  CHANGELOG did not say so (a line there now does): its publish run took the commit merged just after the release
  (#573) in place of the release itself. A workspace already on 0.3.5 has them; this release only records them.

### Fixed

- `mesh(a, b, { centre })` works out the contact ratio, and the working pressure angle it returns, at the centre
  given, not at the one the gears need: 20 teeth on 40 at module 1 set 31 mm apart now fail `mesh.contact` at 0.74
  (they passed at 1.63). Pairs set apart so far that the teeth never meet fail and say so, helical pairs too (a long
  twist no longer makes up for teeth that don't reach), and so do axes so close that the base circles overlap, or at
  no distance at all. A pair off its centre that passed before can now warn or fail.
- `mesh.centre` read a pinion in a ring the wrong way round: moved out from the ring's centre its teeth go deeper,
  so it is tighter, not looser. It now says so, and a pinion pushed too far out fails.
- `contact()` fails a pair that never touches as drawn (`mesh.contact`, "the teeth don't touch at ... steps"), instead
  of passing it with "Infinity mm of play"; its `backlash` is then `{ least: null, most: null }`. No finding prints
  Infinity or NaN.
- `contact()` tests the outlines wherever the teeth can meet (inside both tip circles), not only within 3.5 modules of
  the pitch point, so a pinion fouling its ring further round fails (20 teeth in a ring of 23, 24 or 26).
- A pinion in a ring is judged by KHK's trochoid interference condition, which honours shift and the centre, in place
  of the rule that a ring needs 10 teeth more than its pinion: 20 in 28 and 52 in 60 now warn (they clear by the
  backlash) instead of failing, and a shifted 12 in 24, which passed, now fails.

### Added

- `mesh.tipClearance`: the room under the tips where the axes are. Shifted pairs lose it (18 on 18 both shifted a
  whole module dig 0.165 mm into the roots); it fails below none, warns under a tenth of a module, and gives the
  shortened `addendum` for each gear (ISO 21771's (x₁ + x₂ − y) module shortening) in `values.addendum`, reckoned at
  the centre the gears need; tips that dig in because the axes are set too close are told to move the axes instead.
  `mesh()` returns the room as `clearance`.

Upgrading: no printed size moves; tips are still drawn full. A shifted pair that `mesh.tipClearance` fails needs the
addendum it gives on each gear, which shortens the printed tips. Assemblies with gears off their nominal centre, or
rings close to their pinions, may give new warnings or failures in `cad check`.
