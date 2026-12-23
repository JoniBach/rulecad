---
title: --json answers with data on every command that has data, and is refused on the rest
bump: minor
---

### Added

- `--json` on `cad status`, `cad release` (and `--dry-run`), `cad diff`, `cad link`, `cad show`, `cad printed`,
  `cad trust`, `cad agents`, `cad measure` (and `--profile`), `cad match`, `cad compare`, `cad coupons`,
  `cad rules draft` and `cad preview` (of an object, an assembly or a board) answers with data: the same
  `{ "format", "command", "subject", "kind", ... }` as the other answers, with what each command found or wrote
  beside it (`projects`, `releases`, the links, the files). The README's "What `--json` answers" lists every command
  and what it gives, and `schemas/check-output.schema.json` takes an answer with data and no findings.
- `cad measured <project>/<assembly> --table --json` answers in the same shape, and names the printer's rule set by its
  own name (`"printer": "x1c"`) beside its rows.
- `cad help` says which commands take `--json`, and `cad help <command>` says when one answers only in words.

### Changed

- `cad import-kle`, `cad clone`, `cad rules draw`, `cad animate` and `cad help` refuse `--json`
  (`option.not-taken`, the refusal itself as data): they answer only in words (what they wrote, a drawing, a page to
  play, the help text). Before, each took `--json` and printed words with exit 0.
- `cad set <project>/<object> --json` answers as every other edit does: `file` is the object's path in the workspace
  (`projects/home/objects/box.json`, not the whole path on the computer), and `changes` (`[{ "op", "path", "before",
  "after" }]`) and `findings` are given; `changed`, the names it set, stays beside them for this release. In words, it
  now says the check it was held to (`✓ matches the object schema`) after its line, as the other edits do.
- `cad diff --json` gives the release the changes need as `bump`, since `kind` is what sort of thing the subject is.
- A refusal of an option the command does not take names the command (`"command": "animate"`), where it gave null.

Upgrading: a script that passed `--json` to `cad import-kle`, `cad clone`, `cad rules draw`, `cad animate` or
`cad help` leaves it out (they now exit 1 with it); one that read words from the commands above with `--json` reads
JSON; one that read `file` from an object's `cad set --json` reads a path from the workspace's folder. No check passes
or fails differently, and no printed size moves.
