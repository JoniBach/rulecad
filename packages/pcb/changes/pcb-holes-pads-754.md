---
title: The ring check measures every plated hole, and a hole with no size fails the drill check
bump: patch
---

### Fixed

- The check of the copper ring round each plated hole (the annular ring, which the fab needs wide enough to drill
  without breaking out) looked only at round holes in round pads. A slotted hole, and any hole in a rectangular or
  oval pad (every oval, square or off-centre through-hole pad, a cloned board's pads, square pin-1 pads and a USB-C
  socket's slotted legs), was never measured, however thin its ring. Each is now measured where it is thinnest: a slot
  on its narrow side, a hole off its pad's centre on its near side. They are counted with the plated holes in every
  ring finding. A hole set so far off its pad's centre that it breaks out of the copper fails as having no ring, with
  how far it breaks out.
- A hole, via or plated hole with no size given made the drill check's smallest drill NaN ("smallest NaN mm"), which
  passed. It now fails, naming the hole, and the drill check prints its smallest drill rounded as the other lines do.
  Where tscircuit's own design checks cannot read the board (they stop on a hole with no size), that is now a failure
  of its own and the rest of the checks still run, instead of the check stopping with an error.

Upgrading: a board with a thin ring round a slotted hole or a hole in a rectangular pad, which used to pass, now fails
the ring check (or warns, under JLCPCB's recommended 0.25 mm). Widen the pad or narrow the hole. No printed size moves.
