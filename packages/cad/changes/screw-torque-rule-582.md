---
title: a screw's tightening limit follows one rule with a load and without, a torque given is held against a plastic thread, and screws sharing a load are reckoned at the torque they are all tightened to
bump: patch
---

### Fixed

- With no load on a joint, the most torque a screw was said to be tightened to was the whole of what the seat under its
  head takes; as soon as the joint carried any load, however small, it was half that (`fixings.load_margin`). So a 6 g
  load halved the torque `cad order` gave: an M3 cap screw on PLA into a nut was 0.33 N m with no load and 0.16 N m with
  6 g. It is now half what the seat takes on every joint, within a screw tightened fully (three quarters of its proof
  load), since the clamp a torque gives scatters by a quarter to a third; the same goes for a head on a beam slot's
  lips. `fasten.seat` says the half, and `cad order`, the build page and a frame's tightening by kind of join say "half
  what the seat takes". Where a washer would let the screw be tightened further, `fasten.seat` names the torque it
  would allow.
- A `torque` given for a steel screw into a thread made in the part itself (a pilot, a tapped or a printed thread) was checked only
  against the pressure under the head, so on a joint with no load 0.5 N m on a washer into a PLA pilot, 69% of what
  the thread is estimated to strip at, passed. `fasten.torque` now holds its clamp against the thread: past half the
  stripping load it warns, past the whole of it it fails, naming the most to tighten to.
- Where several screws share a load, each was reckoned at the preload of its own best torque, though all are tightened
  to the least of them; by rounding alone an unloaded screw could be named as the one that takes the most. Each is now
  reckoned at the torque they are all tightened to, and where the top margins are the same to the hundredth,
  `fasten.load` says those screws take the most alike (`refs.alike`), naming the one pulled harder.

Upgrading: with no `torque` given and no load, the torques `cad check`, `cad order` and the build page give fall by
about half where the seat sets them (an M3 cap on PLA: 0.16 N m where it was 0.33; an M5 button on a 2020 beam's
lips: 1.83 N m where it was 3.68); where half what a printed thread strips at was already the less, they do not move.
A `torque` given past half what a plastic thread strips at now warns, and past the whole of it fails. Under a load,
a screw that could have taken more than its neighbours now shows the lower preload it really has, so a slip margin can
fall. No printed size moves.
