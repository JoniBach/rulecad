# Changelog: @rulecad/viewer

What changed in each release, for someone upgrading a workspace.

## 0.3.14: the build page says when a screw's torque is held to half what its thread strips at

### Fixed

- A step on the build page said "at most (what the seat takes)" for a torque that `cad` now holds to half what a printed thread is estimated to strip at. Where the thread sets it (`tighten.thread`), it now says "at most (half what the thread strips at)", as `cad order` does. Nothing else changes, and no printed size moves.

## 0.3.13: parts in hand on the build page

### Changed

- A build page's bought part in hand (`"have": true` in the assembly) says so: `nema17 (17HS4401), in hand`.

## 0.3.12: a frame's sheets (Frames 3)

### Added

- A link's cut-and-drill sheets (`Beams: A`, `Beams: B` ..) open in a Beams tab, as a board's views do, and a beam
  picked in the model (labelled by its mark, `mark A: ...`) offers its own sheet with a `Sheet A ›` button.

## 0.3.11: a frame's build

### Added

- The build page's "Building the frame" section: each numbered step is a button that shows the model at that step.

