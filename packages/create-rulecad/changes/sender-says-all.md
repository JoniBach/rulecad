---
title: the machine sender's dry run always ends with its summary line
bump: patch
---

### Fixed

- `node send.mjs <file> --dry-run`, read by another program (`| less`, `| tail`, a script), could lose its last lines,
  the summary first: the sender left before the pipe had taken them. It now ends once they are written. The arm's and
  the leg's sender are the same file. A workspace made earlier keeps its own copy: replace `process.exit(0)` in the
  dry-run part of `send.mjs` with an `else` round what follows it, or copy the file from a new workspace.

### Printed sizes that moved

- None.
