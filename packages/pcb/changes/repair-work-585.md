---
title: A board's repairs after routing are bounded by work, not time
bump: patch
---

### Fixed

- After routing, the connections in a design-rule error are routed again (the repair). Each try used to be given a
  minute of clock time, so on a busy machine or a slow test runner a try stopped sooner and the board came out with
  other tracks: two people checking the same design could get different results. Each try is now held to a count of
  the router's steps (100 000), the same on every machine, so the same board always gets the same repair. A clock
  stops a try only if it runs for half an hour, as a safety stop; the checks then warn ("routing: … cut short by the
  clock") that the board may come out otherwise on another machine.

Upgrading: a board whose repairs used to run out of their minute may now be repaired further, so its tracks can
differ from the last build (no printed size moves). Routes kept in `.cache/routes` from a repair are found again once,
as the cache now names the work a repair was allowed.
