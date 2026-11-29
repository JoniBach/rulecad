---
title: The lamina frame check loads the frame at each step's worst moment, with what pushes on it
bump: patch
---
### Fixed

- `lamina.frame` loaded the frame only at the end of each step, and only with the flexures' pull at their roots. A catch on the frame that something rides over, a stop or a wall something presses on, all push on the frame too, and a catch pushes hardest part-way through a step, so a frame that a catch bent shut half-way passed. The frame is now loaded with the physics' contact forces on it as well as the flexures' pull, both at each step's end and at the moment the most bears on it away from where it is held. The finding says which step, how far through it, and what loaded the frame then, with each force in newtons. If you upgrade, a lamina whose frame is pushed onto a moving part by a catch, a stop or a wall now warns or fails `lamina.frame` where it passed: stiffen the frame there, or tie it across. The warning that the frame isn't held where it is loaded now says so of what pushes on it as well as of its springs. A build kept in the cache works the frame stage out again once. No printed size changes.
