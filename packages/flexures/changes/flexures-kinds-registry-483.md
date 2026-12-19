---
title: flexures keeps every flexure kind in one registry that every stage reads
bump: patch
---

### Changed

- Each flexure kind (leaf, notch hinge, parallel guide, serpentine and the rest) is now one entry in a registry,
  `kinds.mjs`: the generator that draws it, its model, its ports, its centre lines (or none, for a notch or a
  cartwheel), whether it has blocks of its own at its ends, whether it draws its own rounds where it meets its bodies,
  and whether it moves as one leaf. `ports`, `models`, the physics and the lamina (flooded frames too) all read it.
  It replaces five lists kept by hand in different files, two of them the same list typed twice, where a kind left
  off one silently got another kind's rounds, blocks or legs. A test holds every entry to having every slot.

### Fixed

- A kind with no entry is now refused by name everywhere, with the code `flexure.kind` and a list of the kinds there
  are: `ports` and `lamina` refused it already, without the code or the list; the package's own centre-line lookup
  used to answer an unknown kind as it answers a notch (no centre lines), so a new kind left out of it was solved
  wrongly without a word.
- A lamina joint drawn by its own shape (`shape` with an `axis` or a `pivot`, no `kind`) stopped the lamina with
  "Cannot read properties of null (reading 'taper')" in the free check. It is now checked as a flexure meeting each
  body once.

**Upgrading:** nothing to change in a design: every kind's ports, centre lines, rounds and blocks are as they were,
and the kit's bench designs export the same meshes, byte for byte. `ports` for an unknown kind now says "no ports for
<kind>: give a generator's name (curve, waveSpring, …)", listing them all, and `lamina` says "joint <name>: no flexure
"<kind>": give one of …". No printed size moves.
