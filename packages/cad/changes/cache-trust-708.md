---
title: kept results from elsewhere ignored
bump: patch
---

### Fixed

- Security: cad read back any file in the workspace's `.cache/` whose name matched, and the name is a hash anyone
  with the same version of cad can work out. A workspace that came as an archive, a copy, a shared folder or a
  repository with `.cache/` committed could carry print findings that pass a part that fails, a built shape that is not
  what its design draws (which `cad export` then wrote out to print), or a lamina's stage that passes a mechanism that
  would fail. Now each file cad keeps starts with a line that vouches for it, made with a key of your own kept outside
  every workspace (`~/.config/rulecad/cache-key`, made the first time it is needed, or the file `CAD_CACHE_KEY`
  names). A kept file made with another key, changed since, moved to another name or kept by an older cad is ignored,
  removed and worked out again. The stages and routes a sandboxed design reads are checked by the tool before the
  design starts; the design never sees the key. A route cache shared between your workspaces (`RULECAD_ROUTE_CACHE`)
  is vouched for the same way. A key that `CAD_CACHE_KEY` puts inside a folder a sandboxed design may read stops the
  build, named.
- A recorded `cad optimise` run (`.cache/runs/`) and the record `cad agents` keeps are read back only when this user's
  cad kept them too.

For someone upgrading: every kept result misses once after the upgrade, so the first run of each command is as slow as
a first build (a launcher's physics, an optimisation's densities: minutes). No finding changes and no printed size
moves. The links files in `.cache/links/` are written as before. A lamina's stages and a sandboxed board's routes are
now kept in new folders of `.cache/stages/` and `.cache/routes/`, and an optimisation's densities under new names in
`.cache/densities/`, so an older cad sharing the folder never takes them for spoiled files; the old ones go as the
cache is held to its size, or delete `.cache/` by hand.
