---
title: frame.tip, a frame that would tip over
bump: minor
---
### Added

- `cad check` gives `frame.tip`: whether a frame standing free on its feet (or its lowest ends) tips over, under its
  own weight and under the side push `frame.rack` uses (`"frame": { "rack": { "load" } }`, else 20 N). The solve holds
  every foot down as well as up, so no figure said a frame would fall: a 2020 box 200 x 200 x 940 passed `frame.rack`
  and tips at 2.4 N. It now fails `frame.tip`, naming the feet it tips over and the feet that lift, with the push's
  turn and the weight's hold and the push that tips it (`values.tips`). `frame.rack` gives that push beside its sway.
- What changes for a design: a tall or narrow frame, or one carrying its load beyond or right over its feet, that
  checked clean now fails `frame.tip`. Widen its base, carry the load nearer the middle or lower, or, where it is
  bolted down, say so with `"frame": { "supports" }`: a frame held there is taken as fixed down both ways and is not
  checked for tipping (`frame.tip` says so). No printed size moves.
- `frameTip(s, helpers)` in `lib/framecheck.mjs`: `frame.tip` alone, without the other checks.
