---
title: cad optimise says which cell joins a mechanism in pieces, and never calls one within its limit
bump: minor
---

### Changed

- **A mechanism in pieces as drawn is no longer within its limit.** `cad optimise --json` gives `stress.within: false`
  for one whose drawn shape comes apart or has a loose piece beside it, however low its stress reads. The warning says
  which `"cell"` to give the problem. The command still ends with exit 0 (#1082).
- A flat mechanism with `"robust": true` and a stress or strain limit, on cells of a third of its filter or less, is
  optimised a second time without holding the limit where holding it left the part in pieces. `cad optimise` says so,
  and the line printed before a run gives the steps and the time of both. Such a run takes about half as long again, and
  the layout is a new one (#1082).
- A mechanism is said to barely move when its output moves less than 4 times as far as the optimiser's first step moved
  it, and the warning says how many times. It was said only of one that moved less than the first step did (#1004).
- A robust mechanism under a limit whose steps ran out is told that more steps may not settle it. It was told only to raise
  them, and on some of these the travel falls as the steps rise. Every other run is still told to raise them (#1031).

Upgrading: a program that reads `stress.within` of a mechanism should read `mechanism.joined` too. Where that is false, give
the problem the `"cell"` in `mechanism.finer` and run it again.

### Added

- `mechanism.joined` and `mechanism.finer` in `cad optimise --json`, for a mechanism with a limit or without, and a
  warning when one without a limit is joined only at corners or comes apart.
- `mechanism.loose` in `--json`: each loose piece drawn beside a mechanism, with its size and place. A warning names
  small ones, to be cut out of the part before it is made.

### Printed sizes that moved

- Only a flat robust mechanism under a limit that came out in pieces on fine cells, where the second layout is joined:
  it is a new layout. No other part moves.
