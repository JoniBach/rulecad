---
title: cad never writes, reads or removes a released version through a link in the workspace's .versions folder (security)
bump: patch
---
### Fixed

- cad unpacks a released version of a design (`home/tray@1.2.3`) into the workspace's `.versions` folder to build it,
  on `cad status`, `link`, `show`, `history` and `diff` of a released design, and on `check`, `build`, `values` or
  `export` of a named version. A workspace that came from someone else may hold a `.versions` folder of its own, and a
  link in it (`.versions` itself, a version's folder, a folder in it or one of its files) had cad write files of that
  person's choosing outside the workspace, remove a folder outside named like `tray@1.2.3`, or read a file from
  elsewhere as the release's design. cad now uses nothing under `.versions` that is a link, or a file with a second
  name elsewhere: it stops, names the link, and writes and removes nothing. It is the same guard the `.cache` folder
  has. To go on, look at where the link leads, then remove the `.versions` folder: cad makes it again as it needs it.
- Each file of a released version is now written whole or not at all, so a run stopped part way through no longer
  leaves a file cut short there that later runs would use as it was.
- `cad agents` no longer writes `AGENTS.md`, or adds its line to `CLAUDE.md`, when either is a link: it stops and names
  the link.

Upgrading: nothing to do. A workspace whose `.versions` holds a link now stops with a message naming it. No printed
size moves.
