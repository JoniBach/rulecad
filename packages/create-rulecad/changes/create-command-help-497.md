---
title: The workspace's AGENTS.md says cad help <command> lists each command's options
bump: patch
---

### Changed

- The AGENTS.md a new workspace gets says that `npx cad help <command>` lists the options each command takes, and
  that an option a command does not take is refused by name, as cad now does (issue #497).

Upgrading: nothing to do; `npx cad agents` brings an existing workspace's AGENTS.md up to date. Nothing printed or
made moves.
