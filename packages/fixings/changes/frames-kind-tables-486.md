---
title: one way to tell a material's class, one list of the heads a key turns, and one outline per head
bump: minor
---

### Fixed

- A tapped hole and a thread drawn to print (`holeModel(m, { kind: 'tap' })`, `{ kind: 'thread' }`) told the class of
  their `material` by guessing from its name (a name with steel, stainless or iron in it a steel, one starting alu an
  aluminium, anything else a plastic), while `engagement()` told it by the material's stiffness. The guess missed every
  metal of the kit's own: `al6061`, `al7075`, `ss304` and `s275` were read as plastic, so their holes were asked for 2.5
  diameters of thread. Both now read the class one way (by name, or by the material set's stiffness), and a tapped or
  threaded hole's depth, where none is given, moves:
  - in `al6061` or `al7075` (and `6061`, `6061-T6`, `7075`, `7075-T6`): 2 diameters, from 2.5 (an M5 10 mm, from 12.5;
    an M8 16 mm, from 20);
  - in `ss304` or `s275` (and `304`, `S275JR`): 1 diameter, from 2.5 (an M5 5 mm, from 12.5; an M8 8 mm, from 20).
  A hole given its own depth is warned of as short against these figures in the same way. `aluminium`, `aluminum`,
  `steel`, `stainless`, `stainless steel`, `mild steel` and the kit's plastics read as they did. The holes were deeper
  than needed, never too shallow.
- A material the kit does not know is refused by name in a tapped or threaded hole, as `engagement()` already refused
  it, where the name was guessed at. Some were taken for a plastic (`brass`, `nylon`, `PLA+`); some named a metal and
  were read as one, and are refused now too: `aluminium 6061` (was aluminium), `cast iron` and `galvanised steel` (were
  steel). The message lists the materials there are and says to give the class instead (`material: 'aluminium'`). A
  pilot hole is formed in plastic whatever its material names, as before.
- `engagement()` reads the other names as well (`6061-T6`, `stainless`, `mild steel` ...), where it refused them.
- A tapped or threaded hole reads the workspace's own material sets (`sets`), as `engagement()` does.

### Added

- `HEAD_KEYS`: the figure naming the hex key that turns each head form (cap `head_key`, button `button_key`,
  countersunk `countersunk_key`, set `set_screw_key`), read from the head forms' own figures. @rulecad/frames sizes its
  access holes from it.
- In `@rulecad/fixings/internal`: `materialClass`, the one way the kit tells a material's class, `MATERIAL_CLASSES` and
  `MATERIAL_NAMES` (the other names a material is read by). `MATERIAL_CLASSES` is now a frozen list.

### Changed

- A screw's head outline, its top and its weight come from one table entry per head form, so a head form with none is
  refused by name rather than drawn as a cap. Every head is drawn and weighed as before.

**Upgrading:** a tapped or threaded hole in a metal set, with no depth given, is drawn shallower (above), so a printed
size moves only where such a hole was given a metal material; the kit's own designs give none and do not change. A
design that names a material the kit does not know in a tapped or threaded hole now stops with a message: give it as
its class (`'plastic'`, `'aluminium'`, `'steel'`), or hand in its rule set.
