---
title: routes are kept whole, and never written through a link
bump: patch
---
### Fixed

- A route the autorouter found was written into the route cache (`RULECAD_ROUTE_CACHE`, a workspace's `.cache/routes`
  when cad builds a trusted board) in place: a run stopped part way through left the file cut short, and a file there
  that was a link to a file elsewhere, as a workspace cloned from someone else may carry, had that file overwritten. A
  route is now written to a new file beside its place and then renamed over it: the file is whole or not there, and a
  link in its place is replaced, never written through.

For someone upgrading: nothing to do. No printed size moves.
