---
title: a written stability policy
bump: patch
---
### Changed

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.
- The CHANGELOG opens with where the package stands.

Upgrading: nothing to change; the code is as it was, and no printed size moves.
