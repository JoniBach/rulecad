---
title: The board checks run as an ordered list of small checks, each of which can be run alone
bump: minor
---

### Changed

- `checks()` now runs its checks one after another from a list, each a small function that reads one shared,
  read-only account of the board (its pads and holes, the half holes on its edge, what a clone's source has too) and
  returns its findings. What it says is unchanged: every finding of every board in pcb's own tests comes back in the
  same order, with the same level and words (a test holds them all, with KiCad's check left out, as it differs from
  one computer to another).

### Added

- New, for anyone who wants to run or test one check on its own: `BOARD_CHECKS` (the checks, in the order `checks()`
  runs them) and `boardContext(json, values, matrix, source, options)` (the account the checks read; `options.kicadDrc`
  runs another KiCad check in place of KiCad's, so that a test can run without KiCad). These are new public names of
  the package. `BOARD_CHECKS` is frozen, as `checks()` runs it for everything that imports pcb.

Upgrading: nothing to change. No finding, and no printed size, moves.
