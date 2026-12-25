---
title: a board with its routes kept builds without the router
bump: patch
---
### Fixed

- A board whose routes are all kept in the route cache (`RULECAD_ROUTE_CACHE`, or a workspace's `.cache/routes`) now
  builds where the autorouter isn't installed. The router used to be loaded before the cache was read, and a route
  was kept under the version of the router found installed, so a machine without it stopped with "the autorouter
  isn't installed" even when the route was there. The cache is now read first, under the router version pcb names
  (the only one it routes with), and the router is loaded only for a route that isn't kept. A kept route that still
  needs a repair needs the router too, and says so with the install line.
- pcb's documents no longer give `jscad-electronics`, which pcb stopped installing, as a reason for its Node 24
  floor: the floor stays, because `circuit-to-svg` asks for Node 24.

Upgrading: nothing to change. Routes kept by a router installed at the version pcb names are found as before. No
copper, hole or printed size moves.
