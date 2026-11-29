---
title: the long findings and comments are written in short lines
bump: patch
---

### Changed

- No line of the package's code runs past 120 columns any more: each long finding, error message and comment is
  written in pieces of a line or so, joined, and a long pattern is built from two. Every finding, every message and
  every figure is word for word as before; nothing the package draws or works out has changed.

Upgrading: nothing to do. cad keys its cached builds on the code of the packages a design uses, so a design that uses
fixings is built afresh once, with the same results. No printed size moves.
