---
title: The README's table of rule sets is written from the set files
bump: patch
---

### Changed

- The README's table of rule sets has one row a set, by part: its name, its part, what its file says it is and how many
  rules it holds, written from the files by `node scripts/rules-table.mjs` (the list `cad rules list` prints), so it no
  longer falls behind them. It replaces the hand-written table, which grouped the sets by family; what each set is
  stays in its file's `_doc`. No figure changes.
