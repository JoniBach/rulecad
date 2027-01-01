---
title: a place, a fit or a count that is no number is refused; the memory of a union that falls back is freed
bump: minor
---

### Changed

- What drew a shape with corners that are no number is refused with `shapes.input`, by the field's name (#1129): an `at`
  with NaN, Infinity or a text in it, NaN as the `fit` of `bearingSeat` or `lm8uuPocket`, and an `lm8uuPocket`
  `clearance` that is no number or is below 0. So are an `at` of two numbers for `beltComb`, which drew a comb of no
  height, the sizes `anchor` is given, and the corners given to `fromOutlines`, `regionShape` and `optimisedSolid`.
- What ran the program out of memory is refused in the same way: `segments` that are endless or over 10,000, over 10,000
  teeth of a `beltComb` (a tiny `pitch`), and over 10,000 `vents` or screws in `nutTrapCut`. Its `hole_count` must be a
  whole number.
- A `text` whose height and stroke are too far apart for JSCAD to draw is refused as `shapes.fit`.

No printed size moves.

Upgrading: a call that is refused now drew a broken shape before, or none at all. Put the number right where the message
names it. Give `beltComb` an `at` of three numbers.

### Fixed

- With `ops('manifold')`, a union, cut or overlap of shapes where one is no closed solid gives back the memory of the
  ones read before it. A long run that met many such shapes grew (#1130).
