---
title: live views answer only to this computer's own names, and only their own page can stop a run
bump: patch
---

### Fixed

- The live views (`cad optimise --watch`, and `@rulecad/cad`'s `liveShape` for a flexure being shaped) now answer only
  when they are opened as `localhost`, `127.0.0.1`, `[::1]`, the address they listen on, or any other address written
  out in numbers (a Tailscale address such as `100.105.235.40` included). A web page from another site could stop a
  shaping run, and a page that pointed its own name at this computer could read either view; both are now refused.
  No printed size moves.

### Added

- `cad optimise --watch --allow-host <name>`, and the `allowHosts` option of `liveView` and `liveShape`: more names to
  open the live view by. If you watch a run from another device by a Tailscale name (`http://jcs-macbook-pro:8090/`)
  rather than its address, add that name with `--allow-host`; opening it by its Tailscale address needs nothing new.
