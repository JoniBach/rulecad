---
title: a mechanism in pieces is never within its limit, and says which cells join it
bump: minor
---

### Changed

- **`stress.within` is false for a mechanism with any piece loose as drawn.** Its cells can hold together by the corners
  they share while the outline drawn from them comes apart, or an arm can hang loose on a support of its own. Such a
  result could say `within: true`, and a program that read only that took it as good. On 1 mm cells the README's robust
  inverter was one: 13 runs of 13 were in pieces, and five of them said they were within their limit. The layouts,
  forces and travels are as they were (#1082).
- **A flat mechanism with `robust: true` and a stress or strain limit may be optimised twice.** Where holding the limit
  leaves it in pieces, on cells of a third of its filter's radius or less, it is optimised again without holding the
  limit, and that layout is given if it is joined. `stress.runs` is then 2, `stress.held` is null, and `result.warnings`
  says so. If it is in pieces too, the warning says so, and that a looser limit will not help. The limit
  still decides the force. Such a run takes about half as long again, and gives a part where there was no force at all.
  Its result is a different layout, so a part made from one comes out new (#1082).
- **More mechanisms are said to barely move.** `mechanism.barelyMoves`, and its warning, now stand for an output that
  travels less than 4 times as far as the run's first step moved it. It was less than the first step's travel, so a
  mechanism that moved 0.071 mm for the first step's 0.051 was not warned of (#1004).

Upgrading: if you read `stress.within` of a mechanism, read `mechanism.joined` too, and where it is false run the
problem again with the `cell` that `mechanism.finer` gives. Cut out what `mechanism.loose` lists. If you printed a
robust mechanism from 1 mm cells, look at it for loose pieces.

### Added

- `mechanism.joined`, with a limit or without: false when a part made from the result would not hold together. `apart`,
  `corners` or `outline` then say what is wrong, `mechanism.finer` gives the cell size to try (mm), and a warning says it
  in words. So a mechanism with no limit can now have a warning where it had none.
- `mechanism.loose`: every piece of the drawn shape that the push is not joined to, with its size, place and whether it
  holds a support. One that holds a support, or is as large as a bar the filter's radius wide and four times as long,
  makes `joined` false. A smaller one is a chip: a warning gives its place, so that you can cut it out. `stress.drawn`
  has the same list.
- The README's "A mechanism in one piece": what was tried to join a robust mechanism, and what each gave. On cells of a
  third of the filter's radius, all of 18 runs were joined, 10 of them with chips of 1 to 4.5 mm² to cut out.

### Printed sizes that moved

- None for a mechanism without `robust`, or for any part that is not a mechanism. A flat robust mechanism that its limit
  left in pieces on fine cells is a new layout; every other robust one is as it was.
