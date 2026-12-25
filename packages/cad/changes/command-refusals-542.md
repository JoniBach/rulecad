---
title: compare, match, import-kle, kit and animate refuse a slip on the command line, or say what they did
bump: minor
---

### Changed

- `cad match` refuses a `--tol` that is not a distance in mm above 0, naming what was given
  (`--tol takes a distance in mm, above 0, as --tol 0.2 (got "abc")`). Before, `--tol abc` and `--tol -1` ran, and
  failed a model that matched exactly ("tolerance NaN mm").
- `cad import-kle` refuses a project that is not there, naming the projects there are, and a layout with no keys in
  it. Before, `cad import-kle kle.json nope/tiny` wrote `projects/nope/layouts/tiny.json` into a folder with no
  `project.json`, which no other command reads, and an empty layout was imported as "0 rows, 0 keys". Make the project
  first (`cad new <project>` or `cad new <project>/<object>`).
- `cad animate` of a lamina mechanism that fails any of its own checks says each failure, before the files it wrote,
  and exits 1. Before, it exited 0 whatever the mechanism's checks found. The sequence is still drawn, as it shows
  what the mechanism does.

### Fixed

- `cad compare --set` names its picture for the setting (`box-wide-vs-deep-h=30.png`), says it in the picture's title,
  and gives it as `set` in the `--json` answer. Both sides are built with the setting, as before. Before, the picture
  took the name of the comparison without the setting and replaced it.
- `cad kit`, `cad plates`, `cad order`, `cad list`, `cad beams`, `cad frame`, `cad machine` and `cad plot` given an
  object say that it is an object and that they take an assembly. Before, they said there was nothing of that name.
- `cad animate <project>/<object> --progress` says what it is doing on stderr while the mechanism is built, which can
  take minutes. Before, `--progress` was taken and nothing was shown.

Upgrading: a script that runs `cad animate` on a mechanism whose checks fail now gets exit 1, with the failures on
stdout above the three files; a script that imports a keyboard layout into a project it has not made must make the
project first. No design's checks change, and no printed size moves.
