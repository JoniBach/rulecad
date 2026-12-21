---
title: Every refusal carries a code, and null input is refused by name
bump: minor
---

### Added

- Every error `@rulecad/fixings` throws when it refuses input now carries a `code` (`fixings.input`, `fixings.name`,
  `fixings.kind`, `fixings.rule`, `fixings.fit` or `fixings.pull`), the `field` refused and the value it `got`, as
  `@rulecad/fea`'s refusals do. The codes are listed in the README (Refusal codes). Branch on `error.code`, not on the
  words. The words of every refusal are as they were.
- `refuse`, `reason` and `passOn` on the internal subpath (`@rulecad/fixings/internal`), which `@rulecad/frames` and
  `@rulecad/motors` use to pass a refusal on under their own words while keeping its code.

### Fixed

- `snapPin`, `snapSocket` and `snapPinModel` (and `@rulecad/flexures`, which passes them on), `fieldShare`,
  `skirtFinger` and `fixingsFor` refuse null or a name where their sizes go, by name, where they threw a raw
  `TypeError`. `snapPin` and `snapSocket` now check their sizes as `snapPinModel` does (a diameter, length, lip,
  depth or wall of 0 or less, or no number, is refused); before, such a pin was drawn from `NaN`.

Upgrading: a program that matched a refusal's words can match its `code` instead; the words have not changed. A
`snapPin` or `snapSocket` given a size that is no number above 0 is now refused rather than drawn wrong. No printed
size moves.
