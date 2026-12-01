---
title: beltLayout refuses impossible tensions and checks its own tension, line and cut
bump: minor
---
### Fixed

- A belt tension far past what the belt takes (1,000,000 N, a slip of units) sized a clamp of thousands of teeth and
  ran the program out of memory. `beltLayout`, `beltPlateModel`, `beltClampModel` and `beltIdlerModel` now refuse a
  tension past the belt's breaking strength (556 N for `gt2-belt-6`) at once, and a clamp that would need more than
  100 teeth for each belt end.
- `runClips` made a list of ten million clips for a run of 1e9 mm, and ran out of memory with a pitch of a millionth
  of a millimetre. It now refuses a pitch under 1 mm and a run of more than 1000 clips, asking whether the figures are
  in millimetres.
- `beltLayout` checked a rail or carriage only when something deep inside failed, with a message naming options the
  caller never gave (`beltIdlerModel: across and stretch are mm`), or not at all (`carriage.travel` of -5 was taken,
  `rail.length` NaN gave a layout with nulls in it, no layout at all a TypeError). Each figure of `rail` (`from`,
  `length`, `width`, `height`) and `carriage` (`top`, `width`, `length`, `holes`, `thread`, `rest`, `travel`, and
  `clearance` and `depth` where given), and `idlerAt` and `cut`, is now refused by its name before anything is sized.
- `beltClampModel` shortened its screws to a shallow carriage thread without a word: with `carriageDepth` 1 its two
  M3 screws went 1 mm in, where steel asks 3 mm. It now warns `fitting.screw`, naming both depths.

### Added

- `beltLayout(...).findings`: the layout's own checks with no push on the belt, which only cad's check made before.
  `belt.tension` fails a tension under the belt's least static tension (9.3 N) and warns past its rated tension
  (173 N); `belt.line` fails a working run further off square than `BELT_DEFAULTS.line`; `belt.tensioner` fails a cut
  length the idler's slot cannot take up.

For someone upgrading: a layout whose tension is past the belt's breaking strength, or whose rail or carriage is
missing a figure, is now refused; one whose tension is under the least or past the rated tension, whose idler is off
square or whose cut cannot be taken up now carries a warn or a fail in `findings` where it used to pass. No printed
size moves.
