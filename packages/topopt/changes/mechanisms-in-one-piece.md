---
title: a mechanism in pieces is never within its limit, and says which cells join it
bump: minor
---

### Changed

- **`stress.within` is false for a mechanism in pieces as drawn.** Its cells can hold together by the corners they share
  while the outline drawn from them comes apart. Such a result could say `within: true`, and a program that read only
  that took it as good. On 1 mm cells the README's robust inverter was one: 13 runs of 13 were in pieces, and five of
  them said they were within their limit. The layouts, forces and travels are as they were (#1082).
- **A flat mechanism with `robust: true` and a stress or strain limit may be optimised twice.** Where holding the limit
  leaves it in pieces, on cells of a third of its filter's radius or less, it is optimised again without holding the
  limit, and that layout is given if it is in one piece. `stress.runs` is then 2, `stress.held` is null, and
  `result.warnings` says so. The limit still decides the force. Such a run takes about half as long again, and gives a
  part where there was no force at all. Its result is a different layout, so a part made from one comes out new (#1082).
- **More mechanisms are said to barely move.** `mechanism.barelyMoves`, and its warning, now stand for an output that
  travels less than 4 times as far as the run's first step moved it. It was less than the first step's travel, so a
  mechanism that moved 0.071 mm for the first step's 0.051 was not warned of (#1004).

Upgrading: if you read `stress.within` of a mechanism, read `mechanism.joined` too, and where it is false run the problem
again with the `cell` that `mechanism.finer` gives. If you printed a robust mechanism from 1 mm cells, look at it for
loose pieces.

### Added

- `mechanism.joined`, with a limit or without: false when a part made from the result would not hold together. `apart`,
  `corners` or `outline` then say what is wrong, `mechanism.finer` gives the cell size to try (mm), and a warning says it
  in words. So a mechanism with no limit can now have a warning where it had none.
- The README's "A mechanism in one piece": what was tried to join a robust mechanism, and what each gave. A hinge needs
  three cells or more across the filter's radius.

### Printed sizes that moved

- None for a mechanism without `robust`, or for any part that is not a mechanism. A flat robust mechanism that its limit
  left in pieces on fine cells is a new layout; every other robust one is as it was.
