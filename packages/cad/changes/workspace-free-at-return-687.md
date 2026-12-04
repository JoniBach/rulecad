---
title: nothing of a cad command is left running in the workspace once it returns
bump: patch
---

### Fixed

- On Windows, a workspace's folder can be moved or removed as soon as a cad command returns. A command that built a
  design in the sandbox now waits, before it returns, until the design's process and the small guard process started
  with it have gone, whether it passes, fails or stops on a refusal; and the guard, and each look at a design's
  memory, no longer sit in the workspace's folder at all. Before, the guard ended a moment after its command, and
  Windows refuses to move or remove a folder while a process sits in it: a script that ran `cad check` and removed the
  folder straight after was refused now and then (`EPERM`). A script of your own that builds a design through the
  library waits the same way when it comes to its end.

Upgrading: nothing to change. A command that ran a design in the sandbox returns about 7 ms later (measured on a Mac):
the time its guard takes to go. A command killed from outside is as it was: its guard ends the design's process. No
printed size moves.
