---
title: releases work below the git root, recover from a failed commit, and keep cad set working
bump: patch
---
### Fixed

- In a workspace in a folder below its git repository's root (as `examples/bench` is), every release command after
  the first (`cad status`, `history`, `diff`, `link --md`, `release --dry-run`, `export <ref>@<version>`) failed with
  git's "exists, but not" error, because a release's files were read from the repository's root. They are now read
  from the workspace. The check that stops a release past uncommitted shared code (`lib/`, `bin/`) now works there
  too: it never saw those files before.
- A release whose commit or tag git refused (a pre-commit hook that fails, a tag that can't be signed) left the bumped
  version and changelog entry behind, and running it again wrote the changelog entry twice. Now the version, the
  changelog, what was staged and any commit already made are put back as they were, and the message says, in plain
  words, that nothing was released and what git said. A changelog entry for the same name and version that was
  never committed (left by such a release) is replaced, never repeated; a committed one (an object named as its
  project, released at the same version as the project) is kept.
- After `cad release <project>` (or `--all`), `cad set <project>` was refused for ever ("version: not allowed here"):
  the release wrote `version` and `release` into `project.json`, which the project schema did not allow. The schema
  now has both fields, and the release writes them into the file as it is laid out, changing nothing else. `cad set
  <project>` leaves them to `cad release` and says so.
- On Windows (where git writes files with Windows line endings), every design showed as "changed since" its last
  release straight after it was released, and a project release refused to go ahead ("has changes since"): the
  design's code was compared with the release's line by line, endings included. Line endings are no longer counted
  as a change.

### Changed

- A release outside a git repository, or where git has no name and email address to commit under, is refused before
  anything is written, saying what to run (`git init`; `git config user.name` and `user.email`), instead of git's own
  error after the version was bumped. `--dry-run` still works without a repository.
- With `--push`, a push that fails now says the release was made and tagged here and how to push it later.
- What changes when you upgrade: nothing to do. A project released with an earlier version can be changed with
  `cad set` again. No printed size moves.
