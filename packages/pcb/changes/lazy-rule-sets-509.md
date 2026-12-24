---
title: thread sets handed to fixings
bump: patch
---
### Changed

- @rulecad/fixings now loads its thread sets when asked. `mountHole` cannot wait for a load, so pcb reads every
  thread set fixings knows as it starts, each by its name in fixings' index, and hands them to it: `mountHole('M2',
  ...)` works as it did.

Upgrading: nothing to change. No printed size moves.
