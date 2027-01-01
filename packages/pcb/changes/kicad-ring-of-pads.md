---
title: KiCad holds a plated pad to its own ring
bump: patch
---

### Fixed

- **A plated pad that passes `pcb.ring` no longer fails KiCad's check for its ring (#1175).** KiCad has one least width
  of copper round a hole, for vias and plated pads alike. The kit wrote the vias' own there. On a board whose vias have
  0.25 mm, a slot with 0.2 mm of copper round it passed the kit's check and failed KiCad's (`Annular width`), and
  `fabFiles` then refused a board with slots. The figure is now the least of the vias' and the plated pads'. It is never
  less than the fab's least for a pad under that: such a pad still fails both.
- A board that names its fab (`fab: v.jlcpcb`) hands the fab's `annular_min` on to KiCad's files. JLCPCB's 0.18 mm is
  taken where it names none.

Upgrading: nothing to change. The `.kicad_pro` file of a board with such a pad says a smaller figure. No hole, copper or
track moves.
