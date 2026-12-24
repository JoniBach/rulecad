---
title: kit rule sets loaded before a design runs
bump: patch
---
### Changed

- @rulecad/frames, @rulecad/fixings and @rulecad/motors now load their rule sets when asked. cad imports every set
  they read and hands it to them before any of its code or a design calls them (`lib/kit-sets.mjs`, made by
  `scripts/rule-index.mjs`), so designs and commands work as they did and need no load step. A design may call
  `v.frames.load` or `v.fixings.load`; a name the package's index does not hold is refused (`rules.unknown`).
- A kept build's key still holds the text of every kit rule set a helper package can load: it reads each package's
  index (`rule-index.mjs`) as well as its static imports, so a corrected set builds again whether or not a design
  loaded it.

Upgrading: nothing to change. No printed size moves.
