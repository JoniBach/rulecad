---
title: builds keyed by the rule sets as modules
bump: patch
---
### Changed

- fixings, frames and motors now import their rule sets as the modules @rulecad/rules publishes beside the `.json`
  files (`m3.mjs`), so that they load from CDNs. A kept build's key reads the figures of a set imported either way, so
  a corrected set in a new @rulecad/rules release still builds every design that uses it again.

Upgrading: nothing to change. Every design builds once more after the upgrade, as after any change to the helper
packages; no printed size moves.
