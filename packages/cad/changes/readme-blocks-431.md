---
title: README examples are run by a test
bump: patch
---

### Fixed

- A test now runs the README's JavaScript examples as written, each copied into a file of its own (#431). The two
  library examples that read a workspace's `home/box` are marked not to be run outside one, with that reason beside
  them; nothing in what the README shows has changed.

Upgrading: nothing to change; no printed size moves.
