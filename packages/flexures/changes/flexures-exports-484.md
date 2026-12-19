---
title: flexures exports a stated list of names and keeps its own helpers inside
bump: minor
---

### Changed

- The package's entry used to pass on everything `core.mjs` exports, so six helpers the flexures are built from were
  reachable from `@rulecad/flexures`. Earlier change notes named some of them (`spiralPath` in 0.5.7, `materialOf` and
  `strainVerdict` in 0.7.0), but no README, example, template or other package of the kit uses any of the six. The
  entry now names what it exports, and a test holds it to that list, so a name added or taken away is a deliberate
  change. No longer exported:
  - `beamProfile`, a beam's thickness along its length;
  - `waveSpringPath` and `spiralPath`, the centre lines of a wave spring and a spiral spring;
  - `materialOf`, the material check every model runs (a model still refuses a wrong material by name);
  - `strainVerdict`, the one margin rule every model judges a strain by (pass at half the limit or less);
  - `STRAIN_CAP`, the highest strain limit a material may give (0.5).
- Every flexure and its model, the composing, curve, beam-solver and lamina functions, `elastica` and `leafFlexed`,
  and the three checks for work of your own (`need`, `said`, `printerOf`) stay exported. The README has a section,
  "What the package exports", that says so.

**Upgrading:** a design or a script that imported one of the six names above from `@rulecad/flexures` (or read it as
`v.flexures.<name>` in a cad design) stops working: draw the spring with `waveSpring` or `spiralSpring`, and judge a
strain with the flexure's own model, which runs the same checks. Nothing else changes: every shape, model and finding
is as it was, and the kit's bench designs export the same meshes, byte for byte. No printed size moves.
