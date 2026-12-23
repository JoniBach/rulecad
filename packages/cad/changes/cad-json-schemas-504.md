---
title: --json answers have published schemas, a format version and one finding shape
bump: minor
---

### Added

- Every `--json` answer that carries findings (`cad check`, the edits, `cad export`, `cad plates`, `cad plot`,
  `cad beams --jigs`) and every refusal now starts `{ "format": "rulecad.check/1", "command", ... }`; an answer with
  findings also says its `subject` (what it is about) and `kind` (`object`, `board`, `assembly`, `problem` or
  `project`). The shapes are published as `schemas/check-output.schema.json` and `schemas/finding.schema.json`, and
  the README's "What `--json` answers" says the version rule: it goes up when a key is taken away or renamed.
- New refusal codes: `design.missing` (no design at the name given) and `cad.refused` (a refusal with no code of its
  own yet, in place of `error`).

### Changed

- A finding's `at` is always a point. The `fit` finding's `at` was a box of one point, `{ lo, hi }`; it is now that
  point, `[x, y, z]`. Any finding a check gives with a box as its `at` is answered with the box as `box` and its middle
  as `at`.
- An assembly's own kind (`fit`, `mechanism`, `plate`) is `assemblyKind` in a check's answer, since `kind` now says
  what sort of thing the subject is. The other keys a check gave before (`object`, `assembly`, `title`, `version`,
  `orientation`, `parts`) stay beside the new ones for this release.
- A value outside its variable's range is refused as `set.range` by `cad set` too (it was `edit.range`), as
  `cad check --set` refuses it, and the value is printed rounded. A refusal no longer has the code `error`,
  nor one of Node's own (`ENOENT`, `ERR_MODULE_NOT_FOUND`): those are `cad.refused` too.
- `cad export` of a plate with `--json` no longer prints the file's path after the JSON: it is the answer's `file`.

Upgrading: a program that reads `at` on a fit finding reads a point (`at`) instead of `at.lo`; one that reads an
assembly check's `kind` reads `assemblyKind`; one that matches `edit.range` or `error` reads `set.range` or
`cad.refused`. Nothing else is taken away. No check passes or fails differently, and no printed size moves.
