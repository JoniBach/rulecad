---
title: The screw check is cut into stages, and the codes its findings are said under come from them
bump: patch
---

### Changed

- The check that follows each screw of a `fasten` (`fastenOf` in `lib/fasten.mjs`) was one function of about 1,700
  lines. It now reads each entry into a joint (the screw, the parts it joins, its hardware, where its screws go) and
  follows each screw through named stages, in order: the axis, the stack, where the head sits, the parts passed, the
  far end, the clearance holes, what holds the screw at the far end, the length, the wall round the far hole, the
  thread engaged, the seat under the head, the torque and the hardware. Each stage takes and gives back plain data
  and can be tested alone (`SCREW_STAGES`, `test/fasten-stages.test.mjs`).
- The list of codes a screw's findings are said under (`CODES`) is made from the stages' own codes, and a stage that
  says a code it does not list is refused, so a new stage cannot have its findings dropped. A finding under a code the
  list lacks is reported after the rest rather than dropped.

Upgrading: nothing to do. `cad check` says the same findings, in the same order and the same words, with the same
figures. No printed size moves.
