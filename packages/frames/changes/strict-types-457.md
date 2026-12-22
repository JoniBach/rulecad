---
title: The working-figure tables have plain types for TypeScript
bump: patch
---

### Fixed

- The working-figure tables (`BELT_DEFAULTS`, `DOOR_DEFAULTS`, `END_DEFAULTS`, `LIFE_DEFAULTS`, `GUIDE_DEFAULTS`,
  `JIG_DEFAULTS`, `PANEL_DEFAULTS`, `SPAN_DEFAULTS`, `ROD_DEFAULTS`, `SERVICE_DEFAULTS` and `WHEEL_DEFAULTS`) are
  declared for TypeScript as what they are, a table of rules by name (`Record<string, Rule>`), not as namespaces of
  changeable values. The package's main module is now checked against its JSDoc (`// @ts-check`) when its types are
  made, so a type that drifts from the code stops the release.

For someone upgrading: nothing changes in JavaScript, and no printed size moves. In TypeScript a table's entries are
now each a `Rule` (`value`, `unit`, `rule`, `kind`, `source`, `checked`), read by any name.
