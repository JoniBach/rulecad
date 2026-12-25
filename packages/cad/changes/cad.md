---
title: the machine description holds numbers, and drawings with mm lengths plot at their size
bump: patch
---
### Fixed

- `cad machine` writes the task's `sheet`, `region` and `volume` as numbers. Before, a figure the
  assembly gives as an expression was copied as written: the drawing arm's sheet stood at
  `["arm.near + arm.sheet_h / 2", 0, 0]`, and is now at `[144, 0, 0]`.
- `cad machine` writes the pen servo's angles (`pen`) as numbers too: an expression there reached the lines that `send.mjs`
  sends to the board.
- `cad plot` draws a shape's length in mm, cm or in at that size, takes a percentage of the right side of the page, leaves
  out shapes hidden by `visibility`, and says its tolerance to three figures (from @rulecad/robots).

Upgrading: a program that worked out the expressions in `<name>.machine.json` itself now finds numbers. A drawing with
units or percentages inside its shapes plots at a different size. No printed size moves.
