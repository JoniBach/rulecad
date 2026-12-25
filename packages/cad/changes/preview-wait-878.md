---
title: cad's own tests give Chrome longer to make a preview
bump: patch
---
### Changed

- How long cad waits for Chrome to make a preview, a minute, can be lengthened by cad's own tests
  (`RULECAD_TEST_CHROME_SECONDS`), which run on slow machines at times (#878). For everyone else the wait is as it was.

Upgrading: nothing to change. No finding, figure or printed size moves.
