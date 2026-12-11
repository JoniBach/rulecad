---
title: A sandboxed design can no longer hand back forged mechanism stages, or board routes, for a later version of itself
bump: patch
---

### Fixed

- Security: a flat mechanism's slow stages (its physics, its flood's probe) are worked out as the design runs, and a
  design run in the sandbox (the default for every workspace) hands them back for cad to keep. The design runs in the
  same process as `@rulecad/flexures`, so it could change `JSON.stringify` or `crypto.subtle.digest` and hand back,
  under the keys of its own failing mechanism, the results of a passing one. cad kept them in a folder named by the
  design's path alone, so once the design was replaced by a plain one at that path (a `git pull`, an edit, a fix
  someone sent), the plain one read them and its check passed a leaf that jams. Now a sandboxed design's stages are
  kept for its code as cad reads it: the design's own file and every file of its project its code imports by a path,
  and those files' imports in turn, and every file of a `node_modules` folder inside its project (a design may import
  from one, and nothing notes which file). A design that is changed, or whose helper is, reads none of what the one before it
  handed back. What a run hands back is kept only when that code reads the same after the run as before it, and the
  design imported no file of its project but those its code names (a design that imports a file by a path built as it
  runs keeps no stages: which file that is can't be told before its next run). A board's routes handed back from the
  sandbox (with `RULECAD_ROUTE_CACHE` set) are kept the same way.
- A file of a design's project whose name only holds the word `node_modules` (`xnode_modules.js`, a folder
  `node_modules2`) is now noted as the design's own when it is imported, as a folder named `node_modules` alone is
  left out: before, such a file was noted by no one, so a forging helper so named had its stages kept, and an honest
  design that imported one was refused as giving a reply cad never makes.

For someone upgrading: stages and routes kept before are not read (their folders are cleared once), so each mechanism
works its stages out again once. After that, an edit of a sandboxed design, or of a helper it imports, works its stages
out again, where before only a change to the stages' own inputs did: for the kit's bench launcher that is the time of a
cold check: about 5 minutes for `launcher/flat`, where a check that finds its stages takes about 15 s (measured on a
busy machine), and much longer for `launcher/inline`. A design kept unchanged reads its stages as before. A design run
in the tool's own process (a trusted workspace) keeps its stages across edits as before, in a folder of its own that no
sandboxed run reads or writes. Up to two earlier versions of each design keep their stages, so switching a branch and
back finds them still there. No printed size moves.
