---
title: The frame checks are cut into named steps, and frame.solve's sentence into clauses
bump: patch
---

### Changed

- The function that turns a built assembly into the frame `cad check` solves (`frameModelOf` in
  `lib/framecheck.mjs`) was one function of about 900 lines. It now runs named steps, in order: the setting (the
  assembly's motion and its `"frame"` options), the beams, the poses, the loads, the supports and feet, the joins, the
  mesh of nodes and elements, and the supports guessed. Each step takes and gives back plain data and is tested alone
  (`test/frame-model.test.mjs`).
- The words of the `frame.solve` finding were one line of nearly 4,000 characters. They are now small clauses, each
  its own function in `lib/frame-text.mjs`, joined in order (`test/frame-text.test.mjs` calls each alone).
- No line of the frame modules (`framecheck`, `guides`, `framebuild`, `joins`, `framesize`, `frameprint`, `beams`,
  `frameheat`, `framegen`, `frames`) is longer than 200 characters: the long findings are sums of shorter pieces.
- `framesize.mjs` has one function for a beam's section axes, where it had two copies.
- `framesContext` has one signature: `framesContext(dir)`, reading this workspace's `rules/` where no folder is
  given. It moved from `lib/frames.mjs` to a module of its own, `lib/frames-context.mjs`, as the design sandbox loads
  `lib/frames.mjs` and may read no files; `lib/beams.mjs` passes the same function on, where it was a wrapper that
  took none.

Upgrading: nothing to do. `cad check`, `cad frame` and `cad order` say the same findings, in the same order and the
same words, with the same figures. No printed size moves. As `lib/frames.mjs` is part of every build's key, designs
kept from before are built again once, the first time each is checked.
