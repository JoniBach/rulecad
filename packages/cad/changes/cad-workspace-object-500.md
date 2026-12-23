---
title: The workspace is an object a program opens, so one process can hold two, and the library prints nothing
bump: minor
---

### Added

- `openWorkspace(root, host)` (`@rulecad/cad/workspace`) opens a workspace: `{ root, host, config, configError,
  ruleDirs, paths, printerOf, notes }`. `locate`, `build`, `resolve`, `checkObject`, `checkAssembly` and
  `buildAssembly` take `{ workspace }`, and `withWorkspace(w, fn)` runs any other call in one. Two workspaces open in
  one process each read their own `cad.config.json`, rule sets and files through their own host, and keep their
  builds in their own `.cache/` (the README's "A workspace in a program").
- A build's result carries `notes` where it had anything to say (a kit's rule set copied into `rules/`, an
  optimisation begun), and the workspace keeps them all in `notes`.

### Fixed

- A workspace in memory (`useHost(memoryHost(files))`) is now the workspace without `CAD_WORKSPACE` naming its root:
  before, cad found its workspace once, from the current folder, as it was first loaded, and the memory host's own
  `cad.config.json` and files were ignored.
- A memory host's test of what lies inside it compares whole folder names: one at `/rulecad-memory` read and wrote the
  files of `/rulecad-memory2` as its own. A root given with a trailing slash is the same folder, and on macOS and
  Windows a path that differs from it only in its capitals is looked up in memory, never read from the disc.
- A board built in one workspace while another open in the same process built one too could read and write its
  routes in the other's `.cache/routes`: the board engine keeps one route store for the process, and it was the
  folder of whichever workspace loaded the engine last. The store now reads the workspace each lookup runs in.
- A path into the workspace spelt another way was taken for a file outside it and read without looking at its links,
  so a link in `rules/` to a file elsewhere was read through it: in other capitals on macOS and Windows
  (`Designs/rules/x.json` for `designs/rules/x.json`), with an accented letter written as a letter and a mark on macOS
  (as a path copied from the Finder often is), or through a link elsewhere to the workspace's folder. Each is now
  looked at as the workspace's own, found by the folder on the disc rather than by its name, and the link refused. A
  memory host takes its root with its accents spelt otherwise for its own as well.
- Two workspaces open in one process at the same folder (two in memory are both at `/rulecad-memory` unless given
  another) could stop each other's builds: a design that reads another's numbers was refused as a loop when the other
  workspace was building that design at the time.
- The note that Node below 25 keeps designs off the network by rulecad alone was given to the first workspace of a
  process only; each workspace that runs a design in the sandbox is now told.
- The library no longer prints: the notes it printed on stderr (the rule set copied, an optimisation begun, Manifold
  not installed, a cache key or size it could not use, a network warning, a board's fab zip left out of a link) are
  notes, which the `cad` command prints as before.

### Changed

- `configError` is no longer exported by `@rulecad/cad/workspace`: read `workspace().configError` (or an opened
  workspace's). `VIEW` is no longer exported by `@rulecad/cad/links`: call `viewPage()`, which reads the workspace a
  call works in. `paths`, `config` and `RULE_DIRS` read whichever workspace a call runs in, the command's unless told
  otherwise, so code that imports them works as before; `WS` is still the command's workspace.

Upgrading: code that imported `configError` or `VIEW` reads `workspace().configError` or calls `viewPage()`. The `cad`
command says and does what it did. No check passes or fails differently, and no printed size moves.
