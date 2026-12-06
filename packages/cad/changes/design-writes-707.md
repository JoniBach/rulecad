---
title: design files written only inside the workspace
bump: patch
---

### Fixed

- Security: the design files cad makes among a workspace's own were written with no check for links. A workspace
  from someone else could hold a folder that is a link to a folder outside (`projects/home/objects`, `rules/`,
  `models/`, `projects/` itself), or a file that is a link to a file outside, there already or not yet; an ordinary
  command then wrote outside the workspace or over a file of yours: `cad new` (an object, a project, an assembly),
  `cad import-kle` (even with `--force`), `cad plates`, `cad clone` (the rule set and the models), `cad measure` (and
  `--profile`, with its outline), `cad measured` (the workspace's copy of a rule set), `cad coupons`, and
  `cad rules draw` and `cad measured --table --out` for a file inside the workspace. The worst: `cad plates` passed
  over a plate file that was a link it could not read, used its name again and wrote the plate through it. Now each of
  these is written whole and only inside the workspace: a link on the way, or a file with a second name elsewhere (a
  hard link), stops the command with `design.link`, naming it, before anything is written; `cad plates` says such a
  file aloud rather than passing it over (any file in the project's `assemblies/` that is a link or hard-linked, as
  it cannot tell whether it is one of its plates). The guard that keeps rule sets, AGENTS.md, CLAUDE.md, the
  measurement ledger and the prints log (the same one now) also refuses a hard-linked file, which it let through; and
  the rule sets `cad rules update` and `cad rules draft` save, AGENTS.md and CLAUDE.md are now written whole, as the
  rest. A design file edited in place (`cad set`, `cad add`, `cad move`, `cad remove` and the other edits,
  `cad fasten`, `cad frame --expand` and `--size --write`, `cad release`'s versions and changelog) was written
  through a second name elsewhere (a hard link), over a file of yours outside the workspace: these are now written
  whole by the same guard, so such a file, or a link to another file of the workspace, stops the edit and is named.

For someone upgrading: nothing changes in a workspace whose folders and files are its own. Where one of them is a link
(or a file hard-linked to a second name), a command that would write it now stops and names it: look at where it
leads, make it a plain folder or file of the workspace's own, and run the command again. No printed size moves.
