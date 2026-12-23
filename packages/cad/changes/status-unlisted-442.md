---
title: cad status names the designs a project's project.json does not list
bump: minor
---

### Added

- `cad status` names, on a line of its own under each project, the designs in its `objects/` folder that its
  `project.json` does not list in `"objects"`: `not listed in project.json: block, guitar`. Before, it listed only
  the objects `project.json` named, so a project could hold far more than it showed (the bench's flexures showed 2 of
  its 11 designs). A design is a pair of files, `<name>.js` and `<name>.json`; a helper module with no `.json` beside
  it, or a `.json` with no `.js`, is not one.
- `@rulecad/cad/status`: each project in `status()` carries `unlisted`, those designs' names, sorted (an empty list
  when there are none), and `unlisted(project, listed)` gives them on their own.

Upgrading: a project with designs its `project.json` leaves out prints one more line in `cad status` (and `cad history
<project>`). A program that compares `status()` with a whole object sees the new `unlisted` field. To have a design
released with its project, add it to `project.json`'s `"objects"`. No printed size moves.
