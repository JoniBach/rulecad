---
title: live views answer only to this computer's own names, and only their own page can stop a run
bump: patch
---

### Fixed

- The live views (`cad optimise --watch` and `cad preview <project>/problems/<problem> --watch`, and the view of a
  flexure being shaped, `lib/live-shape.mjs`, which the launcher example's shaping scripts open with `--watch`) now
  answer only when they are opened as `localhost`, `127.0.0.1`, `[::1]`, the address they listen on, or any other
  address written out in numbers (a Tailscale address such as `100.105.235.40` included). A web page from another site
  could stop a shaping run, and a page that pointed its own name at this computer could read either view; both are now
  refused. Neither view can be shown inside another page's frame any more, so a page that hid the view under a button
  of its own can't turn the person's click into a stop. No printed size moves.

### Added

- `cad optimise --watch --allow-host <name>` (and `--allow-host` on the launcher example's `shape-*.mjs` scripts), and
  an `allowHosts` option for `lib/live.mjs`'s `liveView` and `lib/live-shape.mjs`'s `liveShape`: more names to
  open the live view by. If you watch a run from another device by a Tailscale name (`http://jcs-macbook-pro:8090/`)
  rather than its address, add that name with `--allow-host`; opening it by its Tailscale address needs nothing new.
