---
title: Shipped showcase results and time estimates
bump: patch
---

### Added

- A project may carry its problems' optimisation results in `projects/<project>/results/<problem>.json`: the densities,
  kept by the problem as read and a declared solver version rather than by the code's text (so an edit to the solver
  that leaves its answers alone keeps them), and the shape drawn from them. Where the workspace keeps no result,
  `cad check`, `cad optimise` and every build read a shipped one that is for this very problem and this cad's solver
  version, and take it as made here, with no optimisation and no drawing; one that is for another problem or solver
  version, malformed, more than 8 MB, behind a link, or with a shape of more triangles than cad reads from a mesh
  file (two million) is passed over, the run says why, and it optimises as before. On a check, a problem whose grid is
  past the memory cap is not read from a shipped file either: it stops with `optimise.memory`, as it would without one.
  A problem with a stress or strain limit, or a mechanism, is never read from a shipped file nor written to one (its
  result holds a report the file does not keep). The examples' showcase (twist, tree, bin) ships its results, so a
  fresh copy needs no optimisation: twist and tree check in under 20 s on a laptop; bin still takes about three
  minutes, all of it in the sliced print checks of its 250 mm tall lattice, not the optimisation.
  `node scripts/shipped-results.mjs <project folder>` makes them again.
- Before an optimisation, `cad optimise` and `cad check` say what it will take: the grid's cells, the most steps, and
  the time and memory to expect.
- An optimisation a design's build needs is held to half the machine's memory (`CAD_OPTIMISE_MEMORY` megabytes sets
  another cap): on one thread where the threads would hold more, and past the cap it stops with `optimise.memory`,
  naming `cad optimise <project>/<problem>` to run it on its own first. A solid's analysis likewise runs on one thread
  where the threads would pass the cap.

### Fixed

- The showcase's description said its parts were quick to optimise; uncached, each takes from half an hour to over
  two hours on a laptop. It now says their results ship with it.

Upgrading: nothing to do. Kept densities stay kept (their key does not move: nothing is optimised again), kept shapes
are drawn again once from them, as after any change to cad's optimiser, and no printed size moves. A build
that optimises on a machine short of memory may now stop with `optimise.memory` where it ran before: run
`cad optimise` for the problem it names, then check again.
