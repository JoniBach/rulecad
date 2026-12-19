---
title: The print checks run as an ordered list of small checks, each of which can be run alone
bump: minor
---

### Changed

- `check()` now runs its checks one after another from a list, each a small function that reads one shared, read-only
  account of the model (its faces, undersides, layers) and returns its findings. What it says is unchanged: every
  finding of every model in printcheck's own tests comes back in the same order, with the same level, code, words,
  numbers and place (a test holds them all).

### Added

- New, for anyone who wants to run or test one check on its own: `PRINT_CHECKS` (the checks, in the order `check()`
  runs them), `PART_CHECKS` (those run on each part printed), `printContext(model, printer, options)` (the account the
  checks read) and `notedTicks(findings)` (the last step, which turns a tick another finding contradicts into a note).
  These are new public names of the package. The two lists are frozen, as `check()` runs them for everything that
  imports printcheck, and `printContext` refuses a printer it can't read, with the same words as `check()`.

Upgrading: nothing to change. No finding, and no printed size, moves.
