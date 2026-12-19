---
title: contact() and diagram() refuse a driven gear of a kind they do not know
bump: patch
---

### Fixed

- `contact(a, b)` and `diagram(a, b)` took a driven gear of any kind but `'internal'` and `'rack'` for an outer gear,
  so a typing slip (`'Internal'`, `'spur'`) or a worm was measured and drawn as a spur gear with no word said. Both now
  read the kind from one table of the three there are (`external`, the default, `internal` and `rack`) and refuse any
  other by name, listing them.

**Upgrading:** a pair given a kind other than external, internal or rack is now refused: leave `kind` out for an outer
gear. The measures and drawings of every other pair are the same to the byte.
