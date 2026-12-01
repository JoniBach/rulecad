---
title: a new workspace says how to get the kit's coupons and send measurements back
bump: minor
---
### Added

- The template's README and AGENTS.md say how to measure your printer: `npx cad coupons` adds the kit's coupons in
  `projects/coupons` with their `MEASURE.md`, `npx cad measured x1c.pilot_m3=<figure>` writes a result back with no
  assembly, and `npx cad measured --export` gives what was measured as a change to send to the kit. A new workspace
  carries no coupons until that command is run; nothing it builds changes.
