# Changelog: @rulecad/fit

What changed in each release, for someone upgrading a workspace. This file was started after the first releases: those
are described in their pull requests on GitHub.

Where it stands: `closest()`, `closestAt()` and `inside()` measure gaps and overlaps between meshes; `cad check` and
`cad`'s assemblies use them for their fits. It is experimental, as every rulecad package is for now
([STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md)): a patch only fixes faults, and a minor may
change what it offers.

## 0.7.1: follows @rulecad/printcheck 0.11.0

### Changed

- Takes @rulecad/printcheck 0.11.0.

## 0.7.0: homepage on the docs site; a mesh with no faces is refused; the package ships its CHANGELOG.md; a written stability policy; a Web Worker entry

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/fit/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- `closest` and `closestAt` refuse a mesh with no faces (#547). They answered Infinity, as if the two were far apart, so
  a check on an empty mesh passed.

Upgrading: if you measure to a list that may be empty, look at its length first. Gaps between real meshes are as they
were, and no printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.
- The CHANGELOG opens with where the package stands.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Added

- Refusals carry the code `fit.input`, with the field refused and what it got; it is listed in `@rulecad/fit/codes`.

- `@rulecad/fit/worker` runs the fit checks in a Web Worker, so a page stays responsive while they work:
  `fitWorker()` gives `closest`, `closestAt` and `overlapAt`, each as a promise of what the package's own function
  gives, and `cancel()` and `close()` to stop the worker.
  The worker's module, `dist/worker.mjs`, is the package and all it imports in one file, made when the package is
  packed, so it loads as published, with no import map (a worker cannot use the page's); from a CDN as well. A
  refusal comes back as an error with its code. It needs Web Workers (a browser, Deno or Bun), not Node.
- The package now ships that one built file, `dist/worker.mjs`, beside its sources. It holds a copy of `@rulecad/printcheck`, so fit is
  released again whenever printcheck is.
- `@rulecad/fit/codes` lists the codes the worker's refusals carry (`worker.cancelled`, `worker.failed` and the rest),
  each with what it means and what to do, as the other packages' `./codes` do.

Upgrading: nothing to change; existing imports are as they were. No check passes or fails differently, and no printed
size moves.

### Fixed

- The package now ships its `CHANGELOG.md`. Its `"files"` list left the file out, so the package on npm came without
  it, and someone who installed it could not read what changed between versions. Each release still wrote to it, so
  the whole record is there from this version on.

Upgrading: nothing to change. No code changes, no check passes or fails differently, and no printed size moves.

## 0.6.0: closestAt declares its overlap; inside(faces, point), the shape first as every library has it; README examples run as written

### Fixed

- `closestAt` gives `overlap: true` when the two solids run into each other, as its README says, but its type left
  `overlap` out, so a strict TypeScript project reading `closestAt(a, b).overlap` was refused. It is now declared
  (`overlap?: true`). The README shows it in TypeScript.

Upgrading: nothing to do. No result changes.

- The README's JavaScript examples run as written, each copied into a file of its own. A new block shows a JSCAD solid's
  gap through `triangles()` from `@rulecad/printcheck`. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

### Changed

- `inside` takes the solid first and the point second, `inside(faces, point)`, as every library's `inside` does
  (#490). The old order, `inside(point, faces)`, is still read for one release: a point is a list of numbers, and a
  solid's faces never are, so the two cannot be mistaken.

Upgrading: nothing breaks; move calls to `inside(faces, point)`. No answer changes.

## 0.5.5: The README's first example runs as written, in a browser or in Node

### Changed

- The README's first example now gives the two meshes it compares (two small squares of triangles, standing in for your
  own), so it runs as pasted; the repository's browser test runs it in headless Chrome. Nothing in the package's code
  changed, and no printed size moves.

## 0.5.4: follows @rulecad/printcheck 0.8.0

### Changed

- Takes @rulecad/printcheck 0.8.0.

## 0.5.3: the overlap test is fast for nested parts and long panels, and a corner on a surface is a touch

### Fixed

- `overlapAt` and `closestAt` no longer count a corner lying on the other solid's surface as inside it. A lid exactly
  the size of its cavity, a pin resting on the floor or against the roof of a hollow, and solids turned to meet face to
  face were reported as overlapping (`overlap: true`) although they share no volume; they are now a touch (gap 0, no
  overlap). A corner counts only where it lies more than 0.000001 mm inside the other solid.
- The overlap test is much faster where one part sits inside another's box: each solid is cut into triangles once,
  not once per corner, and its corners are tested with the ray grid the face test already used. A pin in a hollow
  housing (about 6,700 + 13,400 triangles) took over a minute and now takes well under a second.
- The search for crossing edges files triangles in cubes sized to them, as the gap search does, and keeps a triangle
  that would fill more than 512 cubes in a list every search reads. A small box through a 2 m panel took 4 s and now
  takes a few milliseconds.

Upgrading: nothing to change. Every other answer is the same; no printed size moves.

## 0.5.2: follows @rulecad/printcheck 0.6.0

### Changed

- Takes @rulecad/printcheck 0.6.0.

## 0.5.1: follows @rulecad/printcheck 0.5.0

### Changed

- Takes @rulecad/printcheck 0.5.0.

## 0.5.0: needs Node 22.13 or later, the version the kit is tested on

### Changed

- @rulecad/fit now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and the
  tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30 April
  2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9 `cad`
  stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a design
  stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.4.1: overlaps between solids that share face planes are found

### Fixed

- `overlapAt` and `closestAt` missed solids that run into each other while sharing face planes: two boxes side by side on one plane, half into each other; a part placed twice; a bar flush with the top and bottom of a block. Their edges lie in each other's faces and their corners on each other's surface, so neither of the old tests fired and they read as merely touching. A third test now looks at a point just inside each face of one solid (a thousandth of a millimetre in, or less on small faces) and asks whether it is inside the other. Faces that only touch are still not an overlap. If you upgrade, pairs like these now say `overlap: true`; `overlapAt` takes a little longer on pairs that touch. No printed size changes.
- The README now says what the gap measures (corners to faces and edges to edges) and describes `inside` and `distanceToFace`.

