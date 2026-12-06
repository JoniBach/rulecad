---
title: lint reads regex patterns and sums of small numbers
bump: minor
---

### Fixed

- `lint()` had no idea of regex literals: after a regex holding a quote, a backtick or `/*`, every later number in the
  file was missed, and the digits in a pattern such as `/\d{3}/` were listed as numbers. A regex is now read as a
  pattern wherever one can start (after an operator, an opening bracket, a comma, a word such as `return`, or at the
  start of the code), to its closing `/` outside a `[character class]`.

### Added

- `lint()` lists a sum made only of 0, 1 and 2 that comes to another number, such as the `2 + 2` in `(2 + 2) * 2`:
  it is an 8 under another name. JavaScript's order of operations is followed, so `v.w - 2 * 2` is listed but
  `v.plate / 2 / 2` (a half of a half of a variable) is not, and a sum that comes to 0, 1 or 2 (`0 - 1`), or a half
  (`1 / 2`), passes.
- `generatedBy(source)`: the script a file's first line, `// generated: <script> …`, says made it, or null.

For someone upgrading: a design with a sum such as `(2 + 2)` or `2 * 2 * 2` in its code now fails the check that every
measurement is a variable: name the figure in the design's .json. No printed size moves.
