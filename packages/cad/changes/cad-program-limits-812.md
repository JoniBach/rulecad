---
title: cad stops with a plain message when git, gh or a syntax check it starts does not finish
bump: minor
---

### Changed

- Every git command cad starts is run with `GIT_TERMINAL_PROMPT=0`, so git with no saved sign-in for a server fails at
  once and says so. Before, `cad release --push` could wait at a prompt for a name and password, which nobody sees
  when a program runs cad. A `--push` that cannot sign in now ends with the release made and tagged, and a line saying
  it was not pushed. To have git ask at the terminal as before, set `GIT_TERMINAL_PROMPT=1` yourself: cad keeps your
  setting.
- The programs cad starts have a time limit: one minute for git reading a workspace, five minutes for `git push`, for
  `gh` making a short link's Gist and for a release's commit and tag (their hooks and signing), ten seconds for Node
  finding the line of a design's syntax error. `CAD_PROGRAM_SECONDS` sets one limit for all of them, in seconds
  (`0` for no limit: a very slow network, a pre-commit hook that runs for minutes). The file browser of `--open` has
  no limit.

### Fixed

- A command no longer waits for ever, saying nothing, when git or `gh` is held up by a slow or broken network or waits
  for a password. Past its time limit the program is stopped and cad says which program it was and what cad was
  doing, in one sentence (`program.stalled`). A release whose push stalls stays made and tagged, and says it was not
  pushed.
- A design's syntax error is still reported, without its line, when the check that finds the line does not finish.

Upgrading: nothing to change unless a release of yours relies on git asking for a password at the terminal, or on a
hook that runs for more than five minutes (see above for both). No printed size moves.
