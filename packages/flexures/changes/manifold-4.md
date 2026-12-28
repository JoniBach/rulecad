---
title: lamina mechanisms and folded sheets run on manifold-3d 4
bump: minor
---

### Changed

- **`lamina`, `foldSheet` and `foldCheck` need manifold-3d 4.** The package's optional peer is `^4.0.0`, no longer
  `^3.5.0`, and version 3 is refused by name (`lamina.manifold`), with the command that puts it right.
- An outline comes back with its true corners only. Some straight sides kept corners along them where two shapes met,
  which made more triangles in the print and nothing else.
- A round on an outline is cut into equal steps of at most 24°, each round from its own start. They were steps of 22.5°
  and what was left over. A square corner still has four steps of 22.5°.
- **A shape with a corner that is not a finite number is refused** (`lamina.shape`). Infinity stopped the build with
  the library's own error, and NaN was read as 0. Version 4 would leave the whole outline out of the checks and the
  print, and say nothing.
- Where inside corners are rounded (`round`, and a flexure's `fillet`), a crack or a film under 0.02 mm thick is closed
  or taken off. Version 4 can leave one, some tenths of a mm long, where a round runs into a side or another round. A
  film that thin drawn in a shape that is rounded goes too: it could not be printed.

### Fixed

- A solid made from an outline holds no memory once it is made. Each left some kilobytes behind, in lists of points that
  version 3 never freed. The package no longer reaches into manifold-3d's own names to free such lists.

### Printed sizes that moved

- The rounds where a flexure meets its bodies, by at most 0.03 mm on a round of 1 mm: the same arc, its flat steps at
  other places along it. A mechanism's volume moves by less than one part in ten thousand, and its size not at all.

### Figures that moved

- A strain peak read at such a round can move a few hundredths. In one of the package's tests it is 0.81%, and was 0.83%;
  it is 0.80% when the steps are made very fine.
- `lamina.across` pushes a body at its corner farthest from what holds it. Where two corners are as far, the order of the
  outline's points decides which is pushed, and that order can change, so the figure can move to the other corner's: on
  the kit's key, one of them gives 0.56 mm and the other 0.70 mm.
- A mechanism that snaps, or one that fails its checks badly, can move further, as a small change in a round decides
  which step it lets go at. Two of the kit's own unfinished designs do. The push-push latch loses a warning that the
  solver did not settle, because it now does. The in-line launcher has one more such warning, and other figures for its
  shot. With rounds of very fine steps, versions 3 and 4 give each of the two the same findings at the same levels.

Upgrading: in a workspace that lists manifold-3d, install the new version in the same command as the kit's, `npm install
@rulecad/cad@latest manifold-3d@4`. A plain `npm install manifold-3d` stays on version 3 where package.json says `^3`. Do
not put version 4 under an earlier version of this package: npm lets you, and its checks then miss faults, as an outline
drawn clockwise reads as nothing. A print made before still fits: make none again for this.
