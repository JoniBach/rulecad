---
title: supports drawn too near, and ledges over walls in many pieces
bump: minor
---
### Changed

- `cad check` warns of a support drawn nearer than half the printer's `support_gap` under a part (`print.breakaway`):
  the two print joined. It passed as a support to snip off. It also warns of a ledge it took for a bridge because the
  wall under it was drawn in many short pieces (`print.ledge`), as a brought-in or optimised mesh often is.
- A shelf across the corner of two walls no longer warns when its free edge is short enough for the printer to bridge.
- Parts printed in place fail for resting on one another (`inplace.support`) however near they are drawn, as before.

Upgrading: an object that was all ticks can gain a warning, and one printed in place can fail for a ledge it passed. No
printed size moves. Each warning says how far apart to draw the support, or how to mend the ledge.
