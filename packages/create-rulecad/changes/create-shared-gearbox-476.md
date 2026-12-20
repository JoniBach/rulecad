---
title: The arm and the leg share one gearbox and one rule set for it, and read the 6800 bearing from the kit's set
bump: minor
---

### Changed

- The planetary gearbox at every joint of the arm and the leg (the housing, sun, planets, carrier, output, spindle,
  bridge and clips) is now the same files in both machines, and its sizes and its motor are one new rule set,
  `rules/gearbox.json`: the plate, the gear faces, the gaps, the flange, the spindle's disc, the bridge, the thickness
  of the link it turns (`link`, the upper arm or the thigh), the forearm's or shin's `boss`, the stack's heights
  (`output_top`, `bridge_low`, `next_flange`, each from the motor's mounting face), the stepper `motor` (17HS4401) and
  its body length `motor_body` (40 mm, before the arm's `motor17`). `rules/arm.json` and `rules/leg.json` keep only
  their machine's own figures; the arm's heights above the bench read the gearbox's (`face + gearbox.bridge_low`), so
  every part and assembly of the arm lists `gearbox` in its `uses` beside `arm`.
- The bridge and the spindle read the 6800 bearing's bore, outside diameter and width from the kit's `bearing-6800`
  rule set through their `uses` (`bearing_6800.bore`). The hand copies in the machines' rule sets (`bearing_bore`,
  `bearing_outer`, `bearing_width`) are gone, with their note that a rule set holding words could not be read through
  `uses`: it can, and its words are read as text. The first `cad check` copies the set into the workspace's `rules/`,
  as it does every kit set a design reads. The arm's `switch_pitch` (the endstop's screw spacing) stays in
  `rules/arm.json`, an estimate to measure on your switch, its source note corrected the same way.
- The template machines are written from the kit's own examples (`examples/bench`) when the package is packed, so
  a change to the gearbox is made once, in the repository's `examples/bench/gearbox/`, and reaches the arm, the leg and
  both templates.

Nothing printed moves: every part of a new arm or leg has the same volume and size as before (each part exported and
measured, before and after). Upgrading: an existing workspace keeps its own copies and needs nothing. To take up the
shared gearbox there, copy `rules/gearbox.json` and the eight gearbox parts from a new workspace's machine, and the
`rules/arm.json` (or `leg.json`) and the files that read it, or make a new workspace and move your own changes into it.
