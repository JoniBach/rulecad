---
title: README examples run as written
bump: patch
---

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. The chain block imports `chain`;
  the block file's shape, a description rather than code, is marked not to be run. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.
