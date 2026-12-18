---
title: A board builds where pcb is installed without the autorouter
bump: patch
---

### Fixed

- The board engine's identity, which a board's build and its build cache record, names the versions of the libraries
  that build a board, the autorouter among them. @rulecad/pcb 0.12 leaves the autorouter to be installed on its own,
  and where it was not installed, every board's build stopped on a package that could not be found, even a board that
  needs no routing. The identity now names a library that is not installed as "not installed", and a board that does
  need the autorouter says so, with the line that installs it. The README's Boards section gives that line.

Upgrading: nothing changes where the autorouter is installed: the identity, and so every cached board, stays as it was.
