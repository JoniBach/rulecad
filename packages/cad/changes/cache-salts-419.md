---
title: slow caches follow their code and libraries, not their comments
bump: patch
---
### Fixed

- A lamina's slow stages (its physics, the flood's probe, its frame's finite elements, kept in `.cache/stages`) were
  kept by the code of `@rulecad/flexures` and `@rulecad/fea` only. An upgrade of manifold-3d or `@jscad/modeling`, or
  a change to `@rulecad/fixings` or `@rulecad/gears`, which flexures calls, read results the old code had made. They
  are now kept by those packages' code too (and `@rulecad/shapes`, which fixings calls), and by the installed versions
  of manifold-3d and `@jscad/modeling`.
- An optimisation's densities (`.cache/densities`) were kept by topopt's code down to its "shapes from results" line,
  but the virtual temperature, which decides every result with `voids: 'prevented'`, was below that line, so a change
  to it kept the old densities. It is now above the line (in `@rulecad/topopt`), and a test holds every function the
  solver calls above it.
- The same key was a hash of the code with its comments, so rewording a comment threw away minutes of solving. The
  code is now hashed without its comment lines and blank lines (`lib/code-text.mjs`): a comment edit keeps the
  densities, and any change to the code optimises again.
- A printed fitting's finite-element results (`.cache/fitting`) are kept by all of `@rulecad/fea`'s code as well as
  by `@rulecad/frames`' own key, which now carries a hash of its code in place of a number written by hand.

For someone upgrading: the first build of a lamina, the first optimisation of each problem and the first check of
each printed fitting work their results out again, once, so they are slower. No printed size moves.
