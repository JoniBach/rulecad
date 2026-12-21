---
title: Every refusal carries a code, and null options are refused by name
bump: minor
---

### Added

- Every error `@rulecad/frames` throws when it refuses input now carries a `code` (`frames.input`, `frames.name`,
  `frames.kind`, `frames.rule`, `frames.fit`, `frames.grid` or `frames.fault`), the `field` refused and the value it
  `got`, made by `@rulecad/fea`'s `refuse()`. A refusal frames passes on from a function it called (a profile read for
  a fitting, a screw from `@rulecad/fixings`) keeps that refusal's code, field and value. The codes are listed in the
  README (Refusal codes). The words of every refusal are as they were.

### Changed

- Where frames passed on a refusal under its own name it no longer rewrites the words by a regular expression; it
  takes off the refusing function's name with `reason()` and refuses again with the first refusal's code
  (`passOn()`), so the words read as before. An error with no code (a fault in the kit, not a refusal) is now thrown
  on as it is, without the caller's name in front.
- The magnet catch tells a magnet size the kit holds no seller's pull for by its code (`fixings.pull`), and
  `fittingFE`'s grid that finds nothing held or loaded by `frames.grid`, not by their words.

### Fixed

- Every exported function refuses null, a name or a number where an object goes (options of null, a belt's layout,
  a cut list, a fitting's figures, a section's loops, `profileModel`'s change) by name, where about fifty of them
  threw a raw `TypeError`. That includes options of null given third (`lengthStopModel`, `squareCornerModel`,
  `drillGuideModel`, `tapGuideModel`, `guideFit`, `railTerms`).
- `beamSheet`, `boughtFitting`, `printedSection`, `section` and `profileFindings` refuse options that are not an object
  (null, a name, a list) by name, where options of null threw a raw `TypeError`. `slotNut` refuses a model of another
  kind (a beam's) and `bracket` a bought bracket's model (`boughtFitting` draws that), where they failed while drawing.
- `profileModel` and `slotModel` read the workspace's figures given as null as none, as `slotNutModel` always has,
  where they threw a raw `TypeError`.

Upgrading: a program that matched a refusal's words can match its `code` instead; the words have not changed. Options
of null, which threw a `TypeError` before, are now refused by name. No printed size moves.
