---
title: cad's core loads in a browser, reading its files through the host, and Node's host is a module of its own
bump: minor
---

### Added

- cad's core (`host`, `workspace`, `design`, `schema`, `edit`, `explain` and `links`) loads in a browser: a bundler
  that builds for the browser (esbuild's `platform: 'browser'`, Vite, webpack) takes the stand-ins in `lib/web/` for
  Node's own modules through the package's `"imports"`, so nothing of Node's is pulled in. A page opens a workspace in
  memory (`openWorkspace(root, memoryHost(files))`), checks it, edits it, builds a design it trusts
  (`{ trusted: true }`) and says why a value is what it is. What needs Node (the sandbox, the board engine, the FE
  solver's threads, zip files) says so with the code `browser.needs-node` rather than running. How: "cad's core in a
  browser" in docs/running-designs.md.
- `@rulecad/cad/host-node` exports `nodeHost`, the host that reads the disc and runs designs in the sandbox. A host
  now says where the kit's files are (`kitFile`), and where a package is installed (`resolveFrom`, `lookupPaths`):
  cad's own schemas, templates, rule sets and sources are read through it, not straight from the disc.
- The published package carries `build-digest.json`, the fingerprint of the kit's sources that a build's cache key is
  made from, worked out when the package is packed: an installed cad reads it rather than every source of the kit at
  its first build, and a browser, which has no sources to read, uses it the same way. It is used only where it names
  the versions of the kit installed alongside; anywhere else (a checkout, a kit upgraded one package at a time) the
  fingerprint is worked out from the sources as before.

### Changed

- `nodeHost` is no longer exported by `@rulecad/cad/host`: import it from `@rulecad/cad/host-node`. In Node,
  `defaultHost` (exported by `@rulecad/cad/host`) is the same host.
- A host given in part to `useHost` or `openWorkspace`, or as a memory host's `outside`, still takes what it leaves out
  from Node's host, but no longer Node's ways to run, load or hash a design from the disc (`runDesign`,
  `runMemoryDesign`, `loadModule`, `importsOf`, `hashFile`) or Node's name, unless it reads files as Node's host does.
  Before, a host that held its own files (an editor's) ran designs through Node's sandbox, which read the design's file
  on the disc, not the text the host held; it now runs a design only when the caller trusts it
  (`{ trusted: true }`), as a workspace in memory does, and is refused (`workspace.untrusted`) otherwise.
- Every host but a workspace in memory (`memoryHost`'s own) is held to the guard against links out of the workspace,
  whatever it is named: a file of the workspace that is a link to a file elsewhere is refused (`workspace.outside`),
  not read. Before, only a host named `node` was, so a host given in part that read the disc through a function of its
  own read such a link as the workspace's own.
- A file a build hashes that is past the size it may be is refused by its size before it is read, on any host that
  can say a file's size: a host given in part, which hashes with Node's `readBytes`, took the whole file into memory
  first.
- `memoryHost(files, { root, outside, modules })` takes the host its reads outside the workspace go to (`outside`,
  Node's unless given) and where a design's `@jscad/modeling` and `@rulecad/shapes` imports lead (`modules`). It runs
  designs in the sandbox only where that host can.

Upgrading: code that imported `nodeHost` from `@rulecad/cad/host` imports it from `@rulecad/cad/host-node`. The `cad`
command says and does what it did. No check passes or fails differently, and no printed size moves.
