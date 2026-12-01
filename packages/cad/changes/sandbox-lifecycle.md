---
title: A design's sandbox stops when cad does; a sandbox or Node too old to run it is said in one sentence
bump: patch
---

### Fixed

- A cad command killed from outside (a closed terminal, a stopped test or CI job) no longer leaves the design it was
  running going on in its sandbox: a small guard process, started with the first sandboxed design of a command, ends
  every sandboxed process still running once the command has gone, however it went. Before, a design that looped for
  ever kept a processor core busy, and held its memory, until someone stopped it by hand.
- A sandbox that ends before it has read its work (as it does on Node 22.0 to 22.12) is the `design.sandbox` refusal,
  with its exit code and what it printed, where cad used to stop with Node's own `EPIPE` stack trace. Every refusal of a
  sandbox that stopped without a reply now gives its exit code too.
- On a Node older than 22.13, cad prints one line, `cad needs Node 22.13 or later; this is Node <version>`, with what
  to do, and exits 1, before anything else loads. Before, only npm's warning on install said so.

Upgrading: nothing to change. A command now starts one more small Node process (the guard) when it first runs a design
sandboxed; it ends with the command. No printed size moves.
