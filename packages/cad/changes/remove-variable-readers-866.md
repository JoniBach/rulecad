---
title: cad remove sees every reader of a variable
bump: minor
---

### Fixed

- `cad remove <project>/<object> <variable>` is refused, naming each place, while an assembly's expression reads the
  variable (`<item>.<variable>` in a position, a fit, a load, an item's `from`, a task or a gait), a pose reads or sets
  it, or another object that has this one in its `uses` reads it, in its variables, variants, anchors or analysis or in
  its `.js` (issue #866). Before, only the object itself and the items that set the variable were looked at: the edit
  went through and the next `cad check` failed. An item or a `uses` that names a release (`tray@0.1.0`) reads that
  release, so it holds nothing back.

Upgrading: nothing to change. A removal that is now refused is one that would have broken the design it names. No
printed size moves.
