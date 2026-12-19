---
title: the edit commands refuse what the next cad check would refuse, cad new --assembly uses the printer, and two small commands
bump: minor
---

### Changed

- `cad set` and `cad add` now refuse an edit to an assembly that the next `cad check` would refuse, naming the file and
  the place in it, and write nothing. Before, they checked the schema and the names, printed their ticks and wrote the
  file, and the check stopped one command later. Now refused as well:
  - a number written as an expression that names no item and no rule set in the assembly's `uses` (`loads.0.mass=abc`,
    or `--max x1c.fit` where `uses` leaves out x1c), a rule its set does not have (`x1c has no rule "lift"`, with the
    rule meant where one is a letter or two out), or a value that works out outside its field's bounds (a mass of
    `0 - x1c.layer`); taking a set out of `uses` that an entry reads is refused the same way (`edit.rule`);
  - an item whose object, variant or assembly the project does not have, with the name meant (`edit.object`);
  - what the build's own first steps refuse, as they expand the frame, its joins, panels, mounts, wire runs and guides
    (a guide's rail running past its beam's end; a bracket join given a screw of its own) (`edit.build`).
  What was wrong before an edit is left to `cad check`, so an edit that mends one thing is never refused for another;
  a second copy of it that the edit writes is refused. A plate's numbers read its printer's rules as `cad check` reads
  them, with or without `uses`, and the variant of a pinned release (`base@1.0.0:tall`) is left to `cad check`, which
  reads that release.
- `cad new <project>/<assembly> --assembly` writes the project's printer in the new assembly's `uses`
  (`"uses": ["x1c"]`), as the template's assemblies have it, so a fit's range can read the printer's rules.
- `cad check`'s `fit.missing` lists the item's parts where the item is there and only the part is not
  (`no such a.lid (a's parts: a.body)`).
- The README's block of edit commands now ends in assemblies that pass `cad check`: the box is bolted down by
  `frame.supports`, its rail sits on drop-in nuts, its load is on the back beam, and the printed fitting a blind join
  cannot take is gone. A test replays the block.

### Added

- `cad add pose <project>/<assembly> id=open hinge=90`: a pose's name as `id=`, as other entries take theirs, beside
  `--name open`.
- `cad remove <project>/<object> <variable>` takes a variable out of an object, refused (`var.referenced`) while
  another variable, a variant, the shape's `v.<name>` or an item of the project's assemblies reads it, listing each.

**Upgrading:** some edits that wrote a file before are now refused with a reason: fix what the refusal names, as the
next `cad check` would have asked. A new assembly's file gains a `uses` entry. No design that passed `cad check`
changes, and no printed size moves.
