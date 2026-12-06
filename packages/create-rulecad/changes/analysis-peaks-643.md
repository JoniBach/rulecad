---
title: The template's agent guide says how to read a peak stress beside a support or load
bump: patch
---

### Changed

- `AGENTS.md` in a new workspace tells an assistant to report the peak stress away from the supports and loads as
  well when `cad check` says the peak sits beside one, and that a `fea.coarse-stress` warning means checking on
  smaller cells.

For someone upgrading: nothing to do; a workspace made before keeps its own copy.
