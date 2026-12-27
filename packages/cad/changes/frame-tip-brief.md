---
title: frame.tip warns on a brief push
bump: minor
---
### Changed

- `cad check`: `frame.tip` gives a warning, not a failure, where a frame standing free tips only while a brief push
  acts: a belt's push, or a motor's reaction, while it accelerates (issue #646). Such a push may only rock the frame
  on its feet. The warning names the push and says what holds the frame once it is over. A warning does not stop
  `cad check` passing, so a machine that failed on a brief push alone now passes with a warning.
- A frame its weights tip still fails, and so does one a load said on a joint in `"loads"` tips: that load gives no
  time and cannot be marked brief, so it is taken to last.
- **A design can newly fail.** The loads that last are now read by themselves too. A frame they tip once a brief push
  is over fails, even where that push steadied it in every case solved. That is why this is a minor.
- A frame that one brief push tips and another steadied in every case solved used to pass in silence. It now gets the
  warning: nothing says the two act at one time.
- `docs/frame-checks.md` and the agent notes on frames say how `frame.tip` reads a brief push.

Upgrading: nothing to change. A frame with no belt and no motor on a joint gives every finding as before. No printed
size moves.
