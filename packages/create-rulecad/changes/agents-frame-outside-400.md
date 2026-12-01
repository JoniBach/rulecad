---
title: AGENTS.md says a generated frame's outside counts its feet and end caps, and which joins need an estimate
bump: patch
---
### Changed

- The workspace's AGENTS.md says that a generated frame asked for by `outside` fits that space with its feet and end
  caps, and that a cube join, or a bracket, gusset, hidden or anchor join with no fitting, is refused unless it says
  `"estimate": true` (as `@rulecad/frames` now does).

For someone upgrading: only new workspaces get the new text. No printed size moves.
