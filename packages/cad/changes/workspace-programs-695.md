---
title: cad never runs a program found in the workspace when it starts git, gh or the file browser (security)
bump: patch
---
### Fixed

- cad started git, `gh` and the file browser (`open`, `explorer`, `xdg-open`) by their names alone, with the workspace
  as their folder. On Windows a program named that way is looked for in that folder before PATH, and on every system a
  PATH with `.` or an empty entry in it looks there too, so a `git.exe` (or `git`) in a workspace that came from someone
  else ran with your full rights, outside the design sandbox, on `cad status`, `link`, `show`, `history`, `diff`,
  `compare`, `release`, or `check` and `build` of a release (`home/tray@1.2.3`). cad now finds each program itself in
  PATH's folders, passing over entries that are not full paths and any folder inside the workspace (npm puts the
  workspace's `node_modules/.bin` on PATH), and starts it by the full path found, never through a shell. When git is
  not found, cad says so in plain words, rather than `spawnSync git ENOENT`.
- A workspace that comes with its `.git` folder brings git's settings and hooks with it. The `git status` and
  `git write-tree` cad runs before a release (`cad release <project> --all --dry-run` too) started the file system
  monitor, the clean filter and the post-index-change hook that the workspace's `.git/config` and `.git/hooks` named.
  Every git command cad runs to read a workspace now has those switched off (the monitor, hooks, the pager, and each
  filter and diff program git's settings name), and git no longer looks inside a submodule, whose own settings are
  not switched off: edits not committed inside a submodule no longer stop a release, one moved to another commit still
  does. cad refuses to run git, saying why, when it cannot read git's settings in full, or when a filter or diff
  program is named under a name that is not plain UTF-8 text (it could not switch that one off). A release's own commit, tag and push still run as they do by hand,
  with the repository's hooks, filters and signing: the cad README (Programs cad starts) and SECURITY.md say so, and
  what to look at before releasing in a workspace that came from someone else.

For someone upgrading: nothing to change, unless git, `gh` or your file browser is only in a folder inside your
workspace or reached by a relative PATH entry: put it in a folder on PATH outside the workspace. A repository's own
filters no longer run when cad looks for uncommitted shared code before a release. No printed size moves.
