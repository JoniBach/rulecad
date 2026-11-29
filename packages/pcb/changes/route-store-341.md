---
title: routeStore keeps the autorouter's results where its caller says
bump: minor
---
### Added

- `routeStore({ get, put })` sets where the autorouter's results are kept, in place of the `RULECAD_ROUTE_CACHE` folder: `get(key)` gives a route's JSON text or nothing, `put(key, text)` keeps one, each key the 64 hex digits of a SHA-256 of the router's input and version, as the folder's file names are. `routeStore(null)` goes back to the folder. cad uses it to run board designs in its sandbox, which can't write files: the routes found there go back to cad, which writes them.
- Upgrading: nothing to do; without a store the folder is used as before. No printed size changes.
