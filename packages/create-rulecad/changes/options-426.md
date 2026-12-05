---
title: npm create rulecad reads every option as given, refuses what it can't use, and leaves no half-made folder
bump: minor
---
### Changed

- An option npm kept for itself (one given before `--`, so npm 7 and later never pass it on) now stops with one line
  saying to put `--` before the options, as `npm create rulecad my-arm -- --machine arm`. Before, such a command made
  the plain soap-tray workspace with no warning.
- A misspelt option (`--machien`) or a second folder name is refused by name; `--machine=arm` is read as
  `--machine arm`.
- `--accuracy` must be a finite number above 0 (`Infinity` was taken and wrote an arm the checks could not read).
- `--robot` takes at most 4.2 kg, the quadruped the leg's stand is checked for; a heavier robot is refused.
- Every value is checked, and every question asked, before anything is written: a refused `--sheet`, `--accuracy`,
  `--robot` or `--share` leaves no folder behind, so the corrected command runs again in the same folder.
- A folder holding only `.git`, `.DS_Store`, `Thumbs.db` or `.gitkeep` (a cloned empty repository) is taken as empty;
  a path to a file is refused as a file, not with an error trace.
- A machine workspace's `npm run check` checks the machine (`arm/arm`, `leg/stand`, `frame/box`), not the soap tray.
- The folder's name replaces `NAME` only in the README's heading; made in the current folder, the next steps print no
  empty `cd` line.

For someone upgrading: an existing workspace is unchanged. A script that ran `npm create rulecad` with its options
before `--` now stops instead of making the soap tray: put `--` before the options. No printed size moves.
