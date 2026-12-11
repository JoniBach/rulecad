---
title: The arm's and leg's streamer stops homing at a dead switch, and the sender ends a job on a lost board or Ctrl-C
bump: minor
---

### Changed

- Homing stops at the joint's travel. An unplugged or broken end switch reads as open, so a home used to drive its
  joint into its end for a full minute (the arm's `out` joint 355 degrees on 241 of travel). The sender now gives each
  home the most steps it may take, the joint's travel from the machine description and 10%, and the streamer stops
  there with `error: endstop not found after <n> steps`. A home also waits for a pen move's or a wait's time to pass,
  as `d` does, and a `!` stops a home under way.
- The sender waits for the streamer's `streamer ready` before it sends the job (a board that did not restart as the
  port opened, as on a second job, must answer `?` instead), and for each answer only as long as the board can need (the time of what can be ahead of that line on the board, a quarter more, and 2 s). A board that falls
  silent (`no reply from the board`), restarts mid-job (`the board restarted at line <n>: its position is lost, home
  again`) or loses its port, an error answer, and Ctrl-C each end the job: the sender sends `!` (stop) and `d` (drivers
  off), waits for them to be written, and exits with an error naming the line. A `!` now goes ahead of a line the
  streamer is holding for room in its queue.

Upgrading: flash the new streamer (`firmware/arm` or `firmware/leg`) and copy the new `send.mjs` and `STREAMER.md` into
an existing workspace's machine project. A streamer flashed before still homes with the new sender, with its 60 s limit
alone. A job on a slow serial link may now stop where it used to wait: the bench test times your board's link. No
printed size moves.
