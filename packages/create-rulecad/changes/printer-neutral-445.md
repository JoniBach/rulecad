---
title: the starter designs name the printer as printer, so they follow whichever printer the workspace names
bump: minor
---
### Changed

- The soap tray, the box, the lid and the lidded box read `printer.line`, `printer.layer`, `printer.hole_comp` and
  `printer.fit` (`"uses": ["printer"]`) in place of `x1c.`: change `"printer"` in `cad.config.json` (the kit has `x1c`,
  `p1s`, `mk4` and `ender3-v3`) and they are drawn and checked for that printer. The README says how, and that
  `npx cad rules draft printer <name>` writes a set for any other printer; AGENTS.md writes `printer.` too.

Upgrading: a workspace made before keeps its designs as they are. On the X1C, the new starter designs print the same
sizes as before.
