---
title: needs Node 24 or later, as two of the libraries it draws with do
bump: minor
---

### Changed

- pcb now states Node 24 or later in its `engines`. It said Node 20.6, while routing needed Node 22 and two of the
  libraries it draws with, `circuit-to-svg` and `jscad-electronics`, state Node 24 only, so npm warned about them
  instead of about pcb. The rest of rulecad needs Node 22.13; pcb is the one package that needs more, and the tests hold
  it to that.
- Routing a board below Node 22 still stops before the router starts, and now says that pcb needs Node 24 or newer.

Upgrading: on Node 22 or 23, npm now warns at install that pcb needs Node 24; boards still build there as before, but
only Node 24 and later are supported. Install Node 24. No printed size moves.
