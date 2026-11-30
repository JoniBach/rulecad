---
title: the sandbox's documents say what a design can do on each Node, and cad warns where the network is open
bump: minor
---

### Added

- Before Node 25, cad says once a run, on stderr, as it runs the first design in the sandbox: `Note: designs can reach the
  network on Node 24: use Node 25 or above for designs you did not write` (with your Node's number). Node's
  permission model covers the network only from Node 25; before that, a design written to get round the sandbox's
  import rules can still send what it reads. Nothing is said from Node 25 on, nor for a trusted workspace, whose
  designs run in the tool's own process.

### Changed

- The README's Sandbox paragraph is now a table of what a design can read, write, import, start and send on Node
  22.13 to 22.14 (where the import hook runs in a worker, so a CommonJS file's `require()` passes it by), Node 22.15
  to 24, and from Node 25, and what holds each. Each row is tried on the Node the tests run on. It says plainly what
  the old paragraph did not: on every Node, a CommonJS file in a design's project can load Node's own modules past
  the import hook and read any file in the folders the sandbox may read (the workspace among them); only Node's
  permission model stops it writing, starting programs and, from Node 25, sending.
- The list of packages a design may import is the hook's own, `ALLOWED` in `lib/sandbox-hooks.mjs`, everywhere: the
  README, AGENTS.md (which had left out `@rulecad/frames`) and the sandbox's own list of what it may read follow it,
  and a test holds the documents to it.

Upgrading: nothing to change. On Node before 25 you see the one-line note on commands that build a design; use Node
25 or above to run designs you did not write. No printed size moves.
