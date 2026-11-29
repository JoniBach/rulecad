---
title: --machine frame offers only boxes that stand
bump: minor
---
### Changed

- `--machine frame` refuses, by name, a box that would tip over under a 20 N push at its top (cad's new
  `frame.tip`): its height may be at most twice its narrower side less 120 mm in 2020 (both profiles) and less 50 mm
  in 3030. A 2020 box 50 x 50 x 600 was offered and tipped at about 1 N; a 3030 box 100 x 100 x 300 at 13.5 N. The
  least 2020 box that stands is 85 x 85 x 50. Sizes inside the new bound are made as before.
- The box's 5 kg load is now shared over the top: 2.5 kg on the middle of the front beam (x3) and 2.5 kg on the back
  beam (x4), in place of all 5 kg on the front beam, over the front feet, where the default 300 x 300 x 350 box tipped
  forward at 8 N. The front beam's sag under its load halves; no printed size moves.
- The README's table of sizes says what limits each end, as measured, the tipping bound among them.
