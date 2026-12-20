---
title: board findings carry codes and values
bump: minor
---

### Added

- Every finding the board checks give (`checks()`, each of `BOARD_CHECKS`, `sameCircuit` and `placementChecks`) now
  carries a code and values, in the kit's one shape `{ level, text, code, values }`. The code is `pcb.` and what was
  checked (`pcb.drill`, `pcb.ring`, `pcb.outline`, `pcb.circuit.split`, ...), the same whatever the words say; the
  values are the numbers behind it (the narrowest track, the thinnest ring, how far a part is from its pin, in mm). The
  README lists every code beside its check. `cad check --json` on a board shows them, so a program can act on a board's
  findings without reading the sentences.

Upgrading: nothing to do. The sentences, the levels and the order of the findings are as they were, and no printed or
drilled size moves; each finding only gains the two fields. A program that matched a finding's words to learn which
check it was can match its code instead.
