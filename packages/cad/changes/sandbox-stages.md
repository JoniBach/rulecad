---
title: what a sandboxed design hands back for the caches is capped, and kept apart from other designs' results
bump: patch
---
### Fixed

- A lamina's slow stages (its physics, its flood's probe) are now kept in a folder of each design's own, `.cache/stages/<design>/`, and a design reads only its own. The name of a kept stage is worked out from the stage's inputs and the library's code, so before, a design in a workspace cloned from someone else could hand back a false result under the name another design of the workspace (your own, added to the clone) would read, and that design's next `cad check` could pass a mechanism that would fail.
- A design in the sandbox may hand back at most 40 stages, 256 MB in all, a build (and a board at most 40 routes, 64 MB in all). The kit's largest launcher makes a handful, its physics about 5 MB and its probe about 9. A reply over either is refused with code `design.sandbox`, and nothing of it is written: before, any number of any size was written, enough to fill the disk or to push every honest result out of the cache.
- The routes the autorouter finds for a board built in the sandbox are written to the design's own folder, `.cache/routes/<design>/`, and read back by that board alone. Before, they were written to the route cache every board reads, and to `RULECAD_ROUTE_CACHE` when you point it at a folder several workspaces share, so one workspace's board could plant routes for another's. Such a shared folder is still read in the sandbox; only boards built in the tool's own process (trusted) write to it.
- Upgrading: the first build of each lamina after the upgrade works out its stages again, once, and stages kept the old way, directly in `.cache/stages/`, are removed. A board built in the sandbox routes again once, and no longer adds to a shared `RULECAD_ROUTE_CACHE`. No printed size changes.
