---
title: a motor's mount, bore and body are closed solids
bump: patch
---
### Fixed

- `mount()` for the NEMA 17, NEMA 14, 28BYJ-48 and N20 (and with a counterbore the 2204 brushless) was not a closed
  solid when its pieces were joined by JSCAD, the default: Manifold refused it as "Not manifold", so a design on the
  manifold engine fell back to JSCAD for it, and printcheck could see holes that were not there. The seams JSCAD's
  union leaves are now joined (`@rulecad/shapes`' `seal`), whichever `ops` joins the pieces; `motor()` and
  `motorParts()` the same. `bore()` with a flat that starts part way up is drawn as one solid, round below and flatted
  above, where a union of the two left edges four faces shared.
- A motor of your own whose shaft's flat is given as wide as the shaft (`shaft_flat_across` equal to its diameter)
  drew a shaft and a bore with one corner twice, an edge three faces shared; that corner is now drawn once.

### Changed

- `bore(model, p)` no longer takes the design's `ops` as a third argument: it is one solid and needs none. A design
  that still passes `v.ops` works as before.

For someone upgrading: the meshes change (cached builds and dimension diffs move); no printed size moves.
