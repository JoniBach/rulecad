---
title: A board builds where pcb is installed without the autorouter, and its engine reads the same
bump: patch
---

### Fixed

- The board engine's identity, which a board's build cache keys on and a board's release records, names the versions
  of the libraries that build a board, the autorouter among them. @rulecad/pcb 0.12 leaves the autorouter to be
  installed on its own, and where it was not installed, every board's build stopped on a package that could not be
  found, even a board that needs no routing. The identity now names the autorouter at the version pcb names as its
  peer, the only version pcb routes with, so it is the same whether the autorouter is installed or not: a board
  released on a machine with it does not read as "board engine changed" on one without it. A board that does need the
  autorouter says so when it is built, with the line that installs it. The README's Boards section gives that line,
  and AGENTS.md says the autorouter is installed on its own.

Upgrading: where the autorouter is installed, the identity is made as before; like every new pcb, 0.12's own code moves
it, so boards are built afresh once. Nothing printed or made moves.
