---
title: The screw check runs in @rulecad/fixings, and cad reads the assembly into it
bump: patch
---

### Changed

- The check that follows each screw of a `fasten` (where its head sits, the holes it passes, what holds it at the
  far end, its length, thread and seat) moved into `@rulecad/fixings/check`, with its stages, its mesh reading and its
  working figures (`FASTEN`, now sourced as working figures of `@rulecad/fixings`). `lib/fasten.mjs` is now the adapter:
  it reads the assembly into the plain joint that check takes (the parts as placed, each screw's axis from an anchor
  or a part's holes, a beam's slot and its slot nut from `@rulecad/frames`, a motor's or a bought part's tapped holes,
  the workspace's rule sets and the project's printer), and says what it finds with what only the assembly knows: the
  key's way to each head with the order of assembly (`fasten.access`) and what a joint carries (`fasten.load`).

Upgrading: nothing to do. `cad check` says the same findings, in the same order and the same words, with the same
figures. No printed size moves.
